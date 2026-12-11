-- Seed opcional para desarrollo. No se aplica automáticamente.
INSERT INTO tournaments (id, slug, name, game, entry_fee_micro_usdc, max_players, status, starts_at)
VALUES
    ('11111111-1111-4111-8111-111111111111', 'friday-night-8ball', 'Friday Night 8-Ball',
     'eight_ball', 10000000, 64, 'open', now() + interval '1 day'),
    ('22222222-2222-4222-8222-222222222222', 'darts-501-open', 'Darts 501 Open',
     'darts_501', 5000000, 32, 'open', now() + interval '2 days'),
    ('33333333-3333-4333-8333-333333333333', 'cricket-night', 'Cricket Night',
     'darts_cricket', 8000000, 16, 'open', now() + interval '3 days'),
    ('44444444-4444-4444-8444-444444444444', 'sunday-8ball-classic', 'Sunday 8-Ball Classic',
     'eight_ball', 25000000, 32, 'open', now() + interval '4 days')
ON CONFLICT (id) DO NOTHING;
