package ethaddr

import "testing"

func TestNormalize(t *testing.T) {
	t.Parallel()

	got, err := Normalize("0x036CbD53842c5426634e7929541eC2318f3dCF7e")
	if err != nil {
		t.Fatalf("Normalize() error = %v", err)
	}
	if want := "0x036cbd53842c5426634e7929541ec2318f3dcf7e"; got != want {
		t.Fatalf("Normalize() = %q, want %q", got, want)
	}

	if !IsZero("0x0000000000000000000000000000000000000000") {
		t.Fatal("IsZero() debía detectar la dirección cero")
	}
	if IsZero("0x00000000000000000000000000000000000000aa") {
		t.Fatal("IsZero() falso positivo")
	}

	invalid := []string{
		"",
		"0x123",
		"036cbd53842c5426634e7929541ec2318f3dcf7e",
		"0x036cbd53842c5426634e7929541ec2318f3dcf7g",
		"0x036cbd53842c5426634e7929541ec2318f3dcf7e00",
	}
	for _, value := range invalid {
		if _, err := Normalize(value); err == nil {
			t.Fatalf("Normalize(%q) esperaba error", value)
		}
	}
}
