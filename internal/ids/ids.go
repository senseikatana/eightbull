package ids

// ValidUUID comprueba el formato 8-4-4-4-12 sin depender de una librería externa.
func ValidUUID(value string) bool {
	if len(value) != 36 {
		return false
	}
	for index, char := range value {
		switch index {
		case 8, 13, 18, 23:
			if char != '-' {
				return false
			}
		default:
			if (char < '0' || char > '9') &&
				(char < 'a' || char > 'f') &&
				(char < 'A' || char > 'F') {
				return false
			}
		}
	}
	return true
}
