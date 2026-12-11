package api

import (
	"net"
	"net/http"
	"strconv"
	"sync"
	"time"
)

const (
	paymentIntentRateLimit  = 30
	paymentIntentRateWindow = time.Minute
)

type rateEntry struct {
	windowStart time.Time
	count       int
}

type rateLimiter struct {
	mu      sync.Mutex
	entries map[string]rateEntry
	limit   int
	window  time.Duration
	now     func() time.Time
}

func newRateLimiter(limit int, window time.Duration) *rateLimiter {
	return &rateLimiter{
		entries: make(map[string]rateEntry),
		limit:   limit,
		window:  window,
		now:     time.Now,
	}
}

func (l *rateLimiter) allow(key string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	entry, ok := l.entries[key]
	if !ok || now.Sub(entry.windowStart) >= l.window {
		entry = rateEntry{windowStart: now, count: 0}
	}
	if entry.count >= l.limit {
		retry := l.window - now.Sub(entry.windowStart)
		if retry < time.Second {
			retry = time.Second
		}
		return false, retry
	}
	entry.count++
	l.entries[key] = entry

	if len(l.entries) > 10_000 {
		for candidate, value := range l.entries {
			if now.Sub(value.windowStart) >= l.window {
				delete(l.entries, candidate)
			}
		}
	}
	return true, 0
}

func clientKey(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	if r.RemoteAddr != "" {
		return r.RemoteAddr
	}
	return "unknown"
}

func (s *Server) withPaymentRateLimit(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		allowed, retryAfter := s.paymentLimiter.allow(clientKey(r))
		if !allowed {
			seconds := int(retryAfter.Seconds())
			if seconds < 1 {
				seconds = 1
			}
			w.Header().Set("Retry-After", strconv.Itoa(seconds))
			writeError(w, http.StatusTooManyRequests, "rate_limited",
				"too many payment intent requests; retry later")
			return
		}
		next.ServeHTTP(w, r)
	})
}
