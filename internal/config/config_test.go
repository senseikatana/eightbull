package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadDefaults(t *testing.T) {
	t.Setenv("CHAIN_ID", "")
	t.Setenv("BASE_HTTP_URL", "")
	t.Setenv("BASE_WS_URL", "")
	t.Setenv("USDC_ADDRESS", "")
	t.Setenv("TREASURY_ADDRESS", "")
	t.Setenv("DATABASE_URL", "")
	t.Setenv("REQUIRED_CONFIRMATIONS", "")
	t.Setenv("RPC_POLL_INTERVAL", "")
	t.Setenv("RPC_TRANSPORT", "")
	t.Setenv("INDEXER_START_BLOCK", "")
	t.Setenv("ENABLE_INDEXER", "")
	t.Setenv("MCP_HTTP_ENABLED", "")
	t.Setenv("CORS_ALLOWED_ORIGINS", "")

	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.ChainID != BaseSepoliaChainID {
		t.Fatalf("chain = %d", cfg.ChainID)
	}
	if cfg.USDCAddress != baseSepoliaUSDC {
		t.Fatalf("usdc = %s", cfg.USDCAddress)
	}
	if cfg.RequiredConfirmations != 12 {
		t.Fatalf("confirmations = %d", cfg.RequiredConfirmations)
	}
	if cfg.ValidatePayments() == nil {
		t.Fatal("sin tesorería los pagos deben estar deshabilitados")
	}
}

func TestLoadRejectsBadChain(t *testing.T) {
	t.Setenv("CHAIN_ID", "1")
	if _, err := Load(); err == nil {
		t.Fatal("esperaba error para chain no soportada")
	}
}

func TestLoadRejectsBadBool(t *testing.T) {
	t.Setenv("CHAIN_ID", "84532")
	t.Setenv("ENABLE_INDEXER", "quizas")
	if _, err := Load(); err == nil {
		t.Fatal("esperaba error para ENABLE_INDEXER inválido")
	}
}

func TestLoadNormalizesTreasury(t *testing.T) {
	t.Setenv("CHAIN_ID", "84532")
	t.Setenv("TREASURY_ADDRESS", "0x036CbD53842c5426634e7929541eC2318f3dCF7e")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.TreasuryAddress != "0x036cbd53842c5426634e7929541ec2318f3dcf7e" {
		t.Fatalf("treasury = %s", cfg.TreasuryAddress)
	}
}

func TestValidatePaymentsRejectsZeroAddress(t *testing.T) {
	t.Parallel()

	cfg := Config{TreasuryAddress: "0x0000000000000000000000000000000000000000"}
	if err := cfg.ValidatePayments(); err == nil {
		t.Fatal("la dirección cero no puede ser tesorería")
	}
}

func TestLoadDotEnv(t *testing.T) {
	t.Setenv("EIGHTBULL_SKIP_DOTENV", "")
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, ".env"), []byte(`
# comentario
EIGHTBULL_TEST_DOTENV="desde-archivo"
export EIGHTBULL_TEST_EXPORTED=valor
`), 0o600); err != nil {
		t.Fatal(err)
	}

	oldDir, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Chdir(dir); err != nil {
		t.Fatal(err)
	}
	defer func() { _ = os.Chdir(oldDir) }()

	os.Unsetenv("EIGHTBULL_TEST_DOTENV")
	os.Unsetenv("EIGHTBULL_TEST_EXPORTED")
	t.Cleanup(func() {
		os.Unsetenv("EIGHTBULL_TEST_DOTENV")
		os.Unsetenv("EIGHTBULL_TEST_EXPORTED")
	})

	LoadDotEnv()
	if got := os.Getenv("EIGHTBULL_TEST_DOTENV"); got != "desde-archivo" {
		t.Fatalf("dotenv = %q", got)
	}
	if got := os.Getenv("EIGHTBULL_TEST_EXPORTED"); got != "valor" {
		t.Fatalf("export = %q", got)
	}
}
