package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/senseikatana/eightbull/internal/api"
	"github.com/senseikatana/eightbull/internal/config"
	"github.com/senseikatana/eightbull/internal/indexer"
	"github.com/senseikatana/eightbull/internal/mcp"
	"github.com/senseikatana/eightbull/internal/rpc"
	"github.com/senseikatana/eightbull/internal/store"
)

var (
	version   = "dev"
	commit    = "unknown"
	buildDate = "unknown"
)

func main() {
	logger := newLogger()
	slog.SetDefault(logger)

	if len(os.Args) < 2 {
		usage()
		os.Exit(2)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	var err error
	switch os.Args[1] {
	case "serve":
		err = runServe(ctx, logger)
	case "index":
		err = runIndex(ctx, logger)
	case "mcp":
		err = runMCP(ctx, logger)
	case "migrate":
		err = runMigrate(ctx, logger)
	case "version":
		fmt.Printf("eightbull-core %s (commit %s, built %s)\n", version, commit, buildDate)
	case "help", "-h", "--help":
		usage()
	default:
		fmt.Fprintf(os.Stderr, "comando desconocido: %s\n\n", os.Args[1])
		usage()
		err = errors.New("unknown command")
	}

	if err != nil {
		logger.Error("command failed", "error", err)
		os.Exit(1)
	}
}

func runServe(ctx context.Context, logger *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	st, err := openStore(ctx, cfg, logger)
	if err != nil {
		return err
	}
	defer st.Close()

	mcpServer := mcp.New(cfg, st, logger)
	apiServer := api.New(cfg, st, logger, mcpServer.Handler())

	var indexerErr <-chan error
	if cfg.EnableIndexer {
		if cfg.DatabaseURL == "" {
			return errors.New("ENABLE_INDEXER=true requiere DATABASE_URL para persistir el cursor")
		}
		if err := cfg.ValidateIndexer(); err != nil {
			return fmt.Errorf("indexer config: %w", err)
		}
		runner, err := newRunner(cfg, st, logger)
		if err != nil {
			return err
		}
		indexerResult := make(chan error, 1)
		indexerErr = indexerResult
		go func() {
			indexerResult <- runner.Run(ctx)
		}()
	}

	httpServer := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           apiServer.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	serverErr := make(chan error, 1)
	go func() {
		logger.Info("http server listening", "addr", cfg.HTTPAddr, "chain_id", cfg.ChainID)
		serverErr <- httpServer.ListenAndServe()
	}()

	select {
	case <-ctx.Done():
		logger.Info("shutdown requested")
	case err := <-serverErr:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case err := <-indexerErr:
		if err != nil && !errors.Is(err, context.Canceled) {
			return fmt.Errorf("indexer stopped: %w", err)
		}
		return errors.New("indexer stopped unexpectedly")
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("shutdown: %w", err)
	}
	return nil
}

func runIndex(ctx context.Context, logger *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if cfg.DatabaseURL == "" {
		return errors.New("DATABASE_URL es obligatorio para el indexer persistente")
	}
	if err := cfg.ValidateIndexer(); err != nil {
		return err
	}

	st, err := store.NewPostgres(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer st.Close()

	runner, err := newRunner(cfg, st, logger)
	if err != nil {
		return err
	}
	return runner.Run(ctx)
}

func runMCP(ctx context.Context, logger *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	st, err := openStore(ctx, cfg, logger)
	if err != nil {
		return err
	}
	defer st.Close()

	server := mcp.New(cfg, st, logger)
	logger.Info("mcp stdio ready", "transport", "stdio")
	go func() {
		<-ctx.Done()
		_ = os.Stdin.Close()
	}()
	if err := server.ServeStdio(ctx, os.Stdin, os.Stdout); err != nil && ctx.Err() == nil {
		return err
	}
	return nil
}

func runMigrate(ctx context.Context, logger *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if cfg.DatabaseURL == "" {
		return errors.New("DATABASE_URL es obligatorio para migrar")
	}
	if err := store.Migrate(ctx, cfg.DatabaseURL); err != nil {
		return err
	}
	logger.Info("migrations applied")
	return nil
}

func openStore(ctx context.Context, cfg config.Config, logger *slog.Logger) (store.Store, error) {
	if cfg.DatabaseURL != "" {
		st, err := store.NewPostgres(ctx, cfg.DatabaseURL)
		if err != nil {
			return nil, err
		}
		logger.Info("postgres store ready")
		return st, nil
	}
	logger.Warn("DATABASE_URL no configurada: usando store en memoria (solo desarrollo)")
	return store.NewMemoryDemo(time.Now().UTC()), nil
}

func newRunner(cfg config.Config, st store.Store, logger *slog.Logger) (*indexer.Runner, error) {
	engine, err := rpc.NewEngine(rpc.EngineConfig{
		ChainID:  cfg.ChainID,
		HTTPURLs: append([]string{cfg.BaseHTTPURL}, cfg.BaseHTTPFallbackURLs...),
		WSURL:    cfg.BaseWSURL,
	})
	if err != nil {
		return nil, fmt.Errorf("rpc engine: %w", err)
	}
	runner := &indexer.Runner{
		Store:                 st,
		Source:                engine,
		Token:                 cfg.USDCAddress,
		Treasury:              cfg.TreasuryAddress,
		RequiredConfirmations: cfg.RequiredConfirmations,
		PollInterval:          cfg.PollInterval,
		StartBlock:            cfg.IndexerStartBlock,
		Logger:                logger,
	}
	if cfg.RPCTransport == "ws" {
		runner.Hints = engine
	}
	return runner, nil
}

func newLogger() *slog.Logger {
	config.LoadDotEnv()
	level := slog.LevelInfo
	switch strings.ToLower(strings.TrimSpace(os.Getenv("LOG_LEVEL"))) {
	case "debug":
		level = slog.LevelDebug
	case "warn":
		level = slog.LevelWarn
	case "error":
		level = slog.LevelError
	}
	return slog.New(slog.NewJSONHandler(os.Stderr, &slog.HandlerOptions{Level: level}))
}

func usage() {
	fmt.Fprint(os.Stderr, `eightbull-core

Uso:
  eightbull-core serve      API HTTP + MCP HTTP (+ indexer si ENABLE_INDEXER=true)
  eightbull-core index      indexer persistente (requiere DATABASE_URL)
  eightbull-core mcp        MCP por stdio
  eightbull-core migrate    aplica migraciones embebidas
  eightbull-core version    versión y commit de build

Variables principales:
  DATABASE_URL, CHAIN_ID, BASE_HTTP_URL, BASE_HTTP_FALLBACK_URLS, BASE_WS_URL, USDC_ADDRESS,
  TREASURY_ADDRESS, REQUIRED_CONFIRMATIONS, RPC_TRANSPORT, ENABLE_INDEXER,
  MCP_HTTP_ENABLED, CORS_ALLOWED_ORIGINS.

`+"`"+`TREASURY_ADDRESS`+"`"+` es obligatoria para crear payment intents.
`)
}
