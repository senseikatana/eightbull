package ethaddr

import (
	"errors"
	"strings"
)

var ErrInvalidAddress = errors.New("invalid EVM address")

// Normalize valida una dirección hexadecimal de 20 bytes y la devuelve en minúsculas.
// No se implementa EIP-55: la comparación on-chain no distingue mayúsculas.
func Normalize(value string) (string, error) {
	value = strings.TrimSpace(value)
	if len(value) != 42 || !strings.HasPrefix(value, "0x") && !strings.HasPrefix(value, "0X") {
		return "", ErrInvalidAddress
	}
	for _, char := range value[2:] {
		if (char < '0' || char > '9') && (char < 'a' || char > 'f') && (char < 'A' || char > 'F') {
			return "", ErrInvalidAddress
		}
	}
	return strings.ToLower(value), nil
}

func Valid(value string) bool {
	_, err := Normalize(value)
	return err == nil
}

func IsZero(value string) bool {
	return strings.EqualFold(strings.TrimSpace(value), "0x0000000000000000000000000000000000000000")
}
