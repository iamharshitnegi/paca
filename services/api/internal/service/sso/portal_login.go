package sso

import (
	"context"
	"crypto/sha256"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"github.com/Paca-AI/api/internal/config"
	domainauth "github.com/Paca-AI/api/internal/domain/auth"
)

// PortalReplayStore marks a portal credential as redeemed across API replicas.
type PortalReplayStore interface {
	RecordFirstUse(context.Context, string, time.Duration) (*time.Time, error)
}

// PortalLogin returns the exchange function for a configured, trusted portal.
func (s *Service) PortalLogin(
	cfg config.PortalLoginConfig,
	users ExternalUserLookup,
	replay PortalReplayStore,
) func(context.Context, string, string) (*domainauth.TokenPair, error) {
	key := []byte(cfg.Secret)
	parser := jwt.NewParser(
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithIssuer(cfg.Issuer),
		jwt.WithAudience(cfg.Audience),
		jwt.WithExpirationRequired(),
		jwt.WithIssuedAt(),
		jwt.WithStrictDecoding(),
	)
	return func(ctx context.Context, rawToken, clientIP string) (*domainauth.TokenPair, error) {
		claims := struct {
			jwt.RegisteredClaims
			Email    string `json:"email"`
			Username string `json:"username"`
		}{}
		_, err := parser.ParseWithClaims(rawToken, &claims, func(*jwt.Token) (any, error) { return key, nil })
		if err != nil {
			return nil, domainauth.ErrInvalidCredentials
		}
		email, err := normalizeExternalEmail(claims.Email)
		if err != nil {
			return nil, err
		}
		ttl := time.Until(claims.ExpiresAt.Time)
		if ttl <= 0 || ttl > 24*time.Hour {
			return nil, domainauth.ErrInvalidCredentials
		}

		seen, err := replay.RecordFirstUse(ctx, fmt.Sprintf("portal:%x", sha256.Sum256([]byte(rawToken))), ttl)
		if err != nil {
			return nil, fmt.Errorf("record portal token exchange: %w", err)
		}
		if seen != nil {
			return nil, domainauth.ErrInvalidCredentials
		}

		u, err := s.resolveExternalUser(ctx, users, email, claims.Username)
		if err != nil {
			return nil, err
		}
		return s.issueSession(ctx, u, clientIP, false)
	}
}
