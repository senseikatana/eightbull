package config

import (
	"bufio"
	"errors"
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/senseikatana/eightbull/internal/ethaddr"
)

const (
	BaseMainnetChainID int64 = 8453
	BaseSepoliaChainID int64 = 84532

	baseMainnetUSDC = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913"
	baseSepoliaUSDC = "0x036cbd53842c5426634e7929541ec2318f3dcf7e"
)

type Config struct {
	Environment           string
	HTTPAddr              string
	DatabaseURL           string
	ChainID               int64
	BaseHTTPURL           string
	BaseWSURL             string
	BaseHTTPFallbackURLs  []string
	USDCAddress           string
	TreasuryAddress       string
	RequiredConfirmations uint64
	PollInterval          time.Duration
	RPCTransport          string
	EnableIndexer         bool
	IndexerStartBlock     uint64
	MCPHTTPEnabled        bool
	AdminToken            string
	StripeSecretKey       string
	StripeWebhookSecret   string
	StripeCurrency        string
	PublicWebURL          string
	CORSAllowedOrigins    []string
}

func Load() (Config, error) {
	LoadDotEnv()

	chainID, err := int64Env("CHAIN_ID", BaseSepoliaChainID)
	if err != nil {
		return Config{}, err
	}

	enableIndexer, err := boolEnv("ENABLE_INDEXER", false)
	if err != nil {
		return Config{}, err
	}
	mcpHTTPEnabled, err := boolEnv("MCP_HTTP_ENABLED", true)
	if err != nil {
		return Config{}, err
	}

	cfg := Config{
		Environment:           env("EIGHTBULL_ENV", "development"),
		HTTPAddr:              env("HTTP_ADDR", "127.0.0.1:8080"),
		DatabaseURL:           strings.TrimSpace(os.Getenv("DATABASE_URL")),
		ChainID:               chainID,
		BaseHTTPURL:           strings.TrimSpace(os.Getenv("BASE_HTTP_URL")),
		BaseWSURL:             strings.TrimSpace(os.Getenv("BASE_WS_URL")),
		BaseHTTPFallbackURLs:  splitCSV(os.Getenv("BASE_HTTP_FALLBACK_URLS")),
		USDCAddress:           strings.TrimSpace(os.Getenv("USDC_ADDRESS")),
		TreasuryAddress:       strings.TrimSpace(os.Getenv("TREASURY_ADDRESS")),
		RequiredConfirmations: 12,
		PollInterval:          12 * time.Second,
		RPCTransport:          env("RPC_TRANSPORT", "ws"),
		EnableIndexer:         enableIndexer,
		MCPHTTPEnabled:        mcpHTTPEnabled,
		AdminToken:            strings.TrimSpace(os.Getenv("ADMIN_TOKEN")),
		StripeSecretKey:       strings.TrimSpace(os.Getenv("STRIPE_SECRET_KEY")),
		StripeWebhookSecret:   strings.TrimSpace(os.Getenv("STRIPE_WEBHOOK_SECRET")),
		StripeCurrency:        strings.ToLower(env("STRIPE_CURRENCY", "eur")),
		PublicWebURL:          strings.TrimRight(env("PUBLIC_WEB_URL", "http://localhost:5173"), "/"),
		CORSAllowedOrigins:    splitCSV(env("CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")),
	}

	if cfg.BaseHTTPURL == "" {
		cfg.BaseHTTPURL = defaultHTTPURL(chainID)
	}
	if cfg.BaseWSURL == "" {
		cfg.BaseWSURL = defaultWSURL(chainID)
	}
	if cfg.USDCAddress == "" {
		cfg.USDCAddress = defaultUSDC(chainID)
	}

	if raw := strings.TrimSpace(os.Getenv("REQUIRED_CONFIRMATIONS")); raw != "" {
		value, parseErr := strconv.ParseUint(raw, 10, 64)
		if parseErr != nil || value == 0 {
			return Config{}, fmt.Errorf("REQUIRED_CONFIRMATIONS inválido: %q", raw)
		}
		cfg.RequiredConfirmations = value
	}

	if raw := strings.TrimSpace(os.Getenv("RPC_POLL_INTERVAL")); raw != "" {
		value, parseErr := time.ParseDuration(raw)
		if parseErr != nil || value < time.Second {
			return Config{}, fmt.Errorf("RPC_POLL_INTERVAL inválido: %q", raw)
		}
		cfg.PollInterval = value
	}

	if raw := strings.TrimSpace(os.Getenv("INDEXER_START_BLOCK")); raw != "" {
		value, parseErr := strconv.ParseUint(raw, 10, 64)
		if parseErr != nil {
			return Config{}, fmt.Errorf("INDEXER_START_BLOCK inválido: %q", raw)
		}
		cfg.IndexerStartBlock = value
	}

	if cfg.TreasuryAddress != "" {
		normalized, normalizeErr := ethaddr.Normalize(cfg.TreasuryAddress)
		if normalizeErr != nil {
			return Config{}, fmt.Errorf("TREASURY_ADDRESS: %w", normalizeErr)
		}
		cfg.TreasuryAddress = normalized
	}
	normalizedUSDC, normalizeErr := ethaddr.Normalize(cfg.USDCAddress)
	if normalizeErr != nil {
		return Config{}, fmt.Errorf("USDC_ADDRESS: %w", normalizeErr)
	}
	cfg.USDCAddress = normalizedUSDC

	if err := cfg.Validate(); err != nil {
		return Config{}, err
	}
	if err := cfg.ValidateFiat(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

func (c Config) Validate() error {
	if c.ChainID != BaseMainnetChainID && c.ChainID != BaseSepoliaChainID {
		return fmt.Errorf("CHAIN_ID %d no soportado: usa %d (Base) o %d (Base Sepolia)",
			c.ChainID, BaseMainnetChainID, BaseSepoliaChainID)
	}
	if c.HTTPAddr == "" {
		return errors.New("HTTP_ADDR no puede estar vacío")
	}
	if c.RequiredConfirmations == 0 {
		return errors.New("REQUIRED_CONFIRMATIONS debe ser mayor que cero")
	}
	if strings.EqualFold(c.USDCAddress, "0x0000000000000000000000000000000000000000") {
		return errors.New("USDC_ADDRESS no puede ser la dirección cero")
	}
	if c.RPCTransport != "ws" && c.RPCTransport != "poll" {
		return fmt.Errorf("RPC_TRANSPORT inválido: %q (usa ws o poll)", c.RPCTransport)
	}
	if c.RPCTransport == "ws" && c.BaseWSURL == "" {
		return errors.New("BASE_WS_URL es obligatorio con RPC_TRANSPORT=ws")
	}
	if c.BaseHTTPURL == "" {
		return errors.New("BASE_HTTP_URL es obligatorio")
	}
	return nil
}

func (c Config) ValidatePayments() error {
	if c.TreasuryAddress == "" {
		return errors.New("TREASURY_ADDRESS no configurada: los payment intents están deshabilitados")
	}
	if strings.EqualFold(c.TreasuryAddress, "0x0000000000000000000000000000000000000000") {
		return errors.New("TREASURY_ADDRESS no puede ser la dirección cero")
	}
	return nil
}

func (c Config) ValidateIndexer() error {
	if err := c.ValidatePayments(); err != nil {
		return err
	}
	if c.BaseHTTPURL == "" {
		return errors.New("BASE_HTTP_URL es obligatorio para el indexer")
	}
	if c.RPCTransport == "ws" && c.BaseWSURL == "" {
		return errors.New("BASE_WS_URL es obligatorio para el indexer con WebSocket")
	}
	return nil
}

func (c Config) IsProduction() bool {
	return strings.EqualFold(c.Environment, "production")
}

func (c Config) CardPaymentsEnabled() bool {
	return c.StripeSecretKey != "" && c.StripeWebhookSecret != "" && c.PublicWebURL != ""
}

func (c Config) ValidateFiat() error {
	if (c.StripeSecretKey == "") != (c.StripeWebhookSecret == "") {
		return errors.New("STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET deben configurarse juntos")
	}
	if c.StripeSecretKey == "" {
		return nil
	}
	if len(c.StripeCurrency) != 3 {
		return fmt.Errorf("STRIPE_CURRENCY inválida: %q", c.StripeCurrency)
	}
	for _, char := range c.StripeCurrency {
		if char < 'a' || char > 'z' {
			return fmt.Errorf("STRIPE_CURRENCY inválida: %q", c.StripeCurrency)
		}
	}
	parsed, err := url.Parse(c.PublicWebURL)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return fmt.Errorf("PUBLIC_WEB_URL inválida: %q", c.PublicWebURL)
	}
	return nil
}

func defaultHTTPURL(chainID int64) string {
	if chainID == BaseMainnetChainID {
		return "https://mainnet.base.org"
	}
	return "https://sepolia.base.org"
}

func defaultWSURL(chainID int64) string {
	if chainID == BaseMainnetChainID {
		return "wss://mainnet.base.org"
	}
	return "wss://sepolia.base.org"
}

func defaultUSDC(chainID int64) string {
	if chainID == BaseMainnetChainID {
		return baseMainnetUSDC
	}
	return baseSepoliaUSDC
}

func env(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func boolEnv(key string, fallback bool) (bool, error) {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return fallback, nil
	}
	value, err := strconv.ParseBool(raw)
	if err != nil {
		return false, fmt.Errorf("%s inválido: %q", key, raw)
	}
	return value, nil
}

func int64Env(key string, fallback int64) (int64, error) {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return fallback, nil
	}
	value, err := strconv.ParseInt(raw, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("%s inválido: %q", key, raw)
	}
	return value, nil
}

func splitCSV(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

// LoadDotEnv carga .env del directorio actual sin sobrescribir variables ya exportadas.
// Es una comodidad de desarrollo; en producción se usan variables de entorno reales.
func LoadDotEnv() {
	if strings.TrimSpace(os.Getenv("EIGHTBULL_SKIP_DOTENV")) == "1" {
		return
	}
	file, err := os.Open(".env")
	if err != nil {
		return
	}
	defer func() { _ = file.Close() }()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimSpace(strings.TrimPrefix(line, "export "))
		key, value, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		key = strings.TrimSpace(key)
		value = unquote(strings.TrimSpace(value))
		if key == "" {
			continue
		}
		if _, exists := os.LookupEnv(key); exists {
			continue
		}
		_ = os.Setenv(key, value)
	}
}

func unquote(value string) string {
	if len(value) >= 2 {
		first, last := value[0], value[len(value)-1]
		if (first == '"' && last == '"') || (first == '\'' && last == '\'') {
			return value[1 : len(value)-1]
		}
	}
	return value
}
