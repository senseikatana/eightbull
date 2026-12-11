package store

import (
	"time"

	"github.com/senseikatana/eightbull/internal/domain"
)

// DemoTournaments permite arrancar la web y la API sin PostgreSQL.
func DemoTournaments(now time.Time) []domain.Tournament {
	base := now.UTC().Truncate(time.Minute)
	created := base.Add(-72 * time.Hour)
	return []domain.Tournament{
		{
			ID:                "11111111-1111-4111-8111-111111111111",
			Slug:              "friday-night-8ball",
			Name:              "Friday Night 8-Ball",
			Game:              domain.GameEightBall,
			EntryFeeMicroUSDC: 10_000_000,
			MaxPlayers:        64,
			Status:            domain.TournamentOpen,
			StartsAt:          base.Add(24 * time.Hour),
			CreatedAt:         created,
		},
		{
			ID:                "22222222-2222-4222-8222-222222222222",
			Slug:              "darts-501-open",
			Name:              "Darts 501 Open",
			Game:              domain.GameDarts501,
			EntryFeeMicroUSDC: 5_000_000,
			MaxPlayers:        32,
			Status:            domain.TournamentOpen,
			StartsAt:          base.Add(48 * time.Hour),
			CreatedAt:         created,
		},
		{
			ID:                "33333333-3333-4333-8333-333333333333",
			Slug:              "cricket-night",
			Name:              "Cricket Night",
			Game:              domain.GameDartsCricket,
			EntryFeeMicroUSDC: 8_000_000,
			MaxPlayers:        16,
			Status:            domain.TournamentOpen,
			StartsAt:          base.Add(72 * time.Hour),
			CreatedAt:         created,
		},
		{
			ID:                "44444444-4444-4444-8444-444444444444",
			Slug:              "sunday-8ball-classic",
			Name:              "Sunday 8-Ball Classic",
			Game:              domain.GameEightBall,
			EntryFeeMicroUSDC: 25_000_000,
			MaxPlayers:        32,
			Status:            domain.TournamentOpen,
			StartsAt:          base.Add(96 * time.Hour),
			CreatedAt:         created,
		},
	}
}

func DemoSubscriptionPlans(now time.Time) []domain.SubscriptionPlan {
	created := now.UTC().Truncate(time.Minute).Add(-72 * time.Hour)
	return []domain.SubscriptionPlan{
		{
			Code:           "supporter",
			Name:           "Supporter",
			Description:    "Apoya eightbull y participa en el ranking mensual de la comunidad.",
			PriceMicroUSDC: 5_000_000,
			PriceCents:     500,
			PeriodDays:     30,
			Active:         true,
			CreatedAt:      created,
		},
		{
			Code:           "club",
			Name:           "Club",
			Description:    "Suscripción de club: torneos ilimitados, reportes y prioridad de mesa.",
			PriceMicroUSDC: 15_000_000,
			PriceCents:     1500,
			PeriodDays:     30,
			Active:         true,
			CreatedAt:      created,
		},
		{
			Code:           "founder",
			Name:           "Founder",
			Description:    "Fondo comunitario, acceso anticipado y mención en el ranking.",
			PriceMicroUSDC: 50_000_000,
			PriceCents:     5000,
			PeriodDays:     30,
			Active:         true,
			CreatedAt:      created,
		},
	}
}
