package migrations

import "embed"

// FS contiene las migraciones versionadas. El runner las aplica en orden lexicográfico.
//
//go:embed *.sql
var FS embed.FS
