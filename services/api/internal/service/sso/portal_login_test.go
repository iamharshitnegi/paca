package sso

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"

	"github.com/Paca-AI/api/internal/config"
	domainauth "github.com/Paca-AI/api/internal/domain/auth"
	userdom "github.com/Paca-AI/api/internal/domain/user"
)

type externalUserLookupFunc func(context.Context, string) (*userdom.User, error)

func (f externalUserLookupFunc) FindExternalUserByEmail(ctx context.Context, email string) (*userdom.User, error) {
	return f(ctx, email)
}

type fakePortalReplay map[string]time.Time

func (f fakePortalReplay) RecordFirstUse(_ context.Context, key string, _ time.Duration) (*time.Time, error) {
	if used, ok := f[key]; ok {
		return &used, nil
	}
	f[key] = time.Now()
	return nil, nil
}

func TestPortalLogin(t *testing.T) {
	t.Parallel()
	const email = "employee@example.com"
	cfg := config.PortalLoginConfig{
		Secret:   "portal-test-key-12345678901234567890",
		Issuer:   "company-portal",
		Audience: "torus-paca",
	}
	now := time.Now()
	for _, tc := range []struct {
		name      string
		mutate    func(jwt.MapClaims)
		method    jwt.SigningMethod
		key       string
		lookupErr error
		user      *userdom.User
		wantOK    bool
	}{
		{name: "provision and redeem once", wantOK: true},
		{name: "preserve existing identity", user: &userdom.User{ID: uuid.New(), Username: "existing"}, wantOK: true},
		{name: "deleted identity", user: &userdom.User{DeletedAt: &now}},
		{name: "bootstrap identity", user: &userdom.User{BootstrapAdmin: true}},
		{name: "ambiguous emails", lookupErr: userdom.ErrEmailTaken},
		{name: "wrong issuer", mutate: func(c jwt.MapClaims) { c["iss"] = "other" }},
		{name: "ticketing audience", mutate: func(c jwt.MapClaims) { c["aud"] = "torus-ticketing" }},
		{name: "no expiry", mutate: func(c jwt.MapClaims) { delete(c, "exp") }},
		{name: "expired", mutate: func(c jwt.MapClaims) { c["exp"] = now.Add(-time.Minute).Unix() }},
		{name: "invalid email", mutate: func(c jwt.MapClaims) { c["email"] = "employee" }},
		{name: "wrong key", key: "different-test-key"},
		{name: "wrong algorithm", method: jwt.SigningMethodHS384},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			claims := jwt.MapClaims{
				"iss": cfg.Issuer, "aud": cfg.Audience, "exp": now.Add(time.Minute).Unix(),
				"email": "EMPLOYEE@example.com", "username": "Portal Name", "role": "SUPER_ADMIN",
			}
			if tc.mutate != nil {
				tc.mutate(claims)
			}
			method, key := tc.method, tc.key
			if method == nil {
				method = jwt.SigningMethodHS256
			}
			if key == "" {
				key = cfg.Secret
			}
			raw, err := jwt.NewWithClaims(method, claims).SignedString([]byte(key))
			if err != nil {
				t.Fatal(err)
			}
			users, sessions := newFakeUsers(), &fakeSessions{}
			svc := &Service{users: users, creator: fakeCreator{users}, sessions: sessions}
			lookup := externalUserLookupFunc(func(ctx context.Context, address string) (*userdom.User, error) {
				if address != email {
					t.Fatalf("lookup email = %q, want %q", address, email)
				}
				if tc.user != nil || tc.lookupErr != nil {
					return tc.user, tc.lookupErr
				}
				return users.FindByEmail(ctx, address)
			})
			login := svc.PortalLogin(cfg, lookup, fakePortalReplay{})
			pair, err := login(t.Context(), raw, "192.0.2.1")
			if !tc.wantOK {
				if !errors.Is(err, domainauth.ErrInvalidCredentials) || sessions.issuedFor != nil {
					t.Fatalf("login error = %v, issued session = %v", err, sessions.issuedFor != nil)
				}
				return
			}
			if err != nil || pair == nil || sessions.issuedFor == nil {
				t.Fatalf("expected a Paca session, got %v", err)
			}
			if tc.user != nil && sessions.issuedFor.ID != tc.user.ID {
				t.Fatal("expected the existing account")
			}
			if tc.user == nil && (sessions.issuedFor.FullName != "Portal Name" || len(users.byID) != 1) {
				t.Fatal("expected one account provisioned from the portal")
			}
			if _, err := login(t.Context(), raw, "192.0.2.1"); !errors.Is(err, domainauth.ErrInvalidCredentials) {
				t.Fatalf("replay error = %v", err)
			}
		})
	}
}
