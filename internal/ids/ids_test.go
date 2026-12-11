package ids

import "testing"

func TestValidUUID(t *testing.T) {
	t.Parallel()

	valid := []string{
		"11111111-1111-4111-8111-111111111111",
		"AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA",
	}
	for _, value := range valid {
		if !ValidUUID(value) {
			t.Fatalf("ValidUUID(%q) = false", value)
		}
	}

	invalid := []string{
		"",
		"1111",
		"11111111-1111-4111-8111-11111111111",
		"11111111-1111-4111-8111-1111111111111",
		"1111111x-1111-4111-8111-111111111111",
		"11111111_1111-4111-8111-111111111111",
	}
	for _, value := range invalid {
		if ValidUUID(value) {
			t.Fatalf("ValidUUID(%q) = true", value)
		}
	}
}
