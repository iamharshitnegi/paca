package sso

import (
	"context"
	"errors"
	"fmt"
	"net/mail"
	"strings"

	domainauth "github.com/Paca-AI/api/internal/domain/auth"
	ssodom "github.com/Paca-AI/api/internal/domain/sso"
	userdom "github.com/Paca-AI/api/internal/domain/user"
)

// ExternalUserLookup includes accounts that Paca administrators soft-deleted.
type ExternalUserLookup interface {
	FindExternalUserByEmail(context.Context, string) (*userdom.User, error)
}

func normalizeExternalEmail(email string) (string, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	address, err := mail.ParseAddress(email)
	if err != nil || address.Address != email || len(email) > 254 {
		return "", domainauth.ErrInvalidCredentials
	}
	return email, nil
}

func (s *Service) resolveExternalUser(
	ctx context.Context, users ExternalUserLookup, email, name string,
) (*userdom.User, error) {
	u, err := users.FindExternalUserByEmail(ctx, email)
	if errors.Is(err, userdom.ErrNotFound) {
		u, err = s.provision(ctx, Claims{Name: name}, email)
		if errors.Is(err, ssodom.ErrAccountExists) {
			// Another valid sign-in can create this email concurrently.
			u, err = users.FindExternalUserByEmail(ctx, email)
		}
	}
	if errors.Is(err, userdom.ErrEmailTaken) {
		return nil, domainauth.ErrInvalidCredentials
	}
	if err != nil {
		return nil, fmt.Errorf("resolve external user: %w", err)
	}
	if u.DeletedAt != nil || u.BootstrapAdmin {
		return nil, domainauth.ErrInvalidCredentials
	}
	return u, nil
}

// DirectoryAuthenticator verifies credentials and returns the directory identity.
type DirectoryAuthenticator interface {
	Authenticate(ctx context.Context, username, password string) (email, name string, err error)
}

// ADLogin authenticates with the configured development directory and issues a session.
func (s *Service) ADLogin(
	users ExternalUserLookup, directory DirectoryAuthenticator,
) func(context.Context, domainauth.LoginInput) (*domainauth.TokenPair, error) {
	return func(ctx context.Context, in domainauth.LoginInput) (*domainauth.TokenPair, error) {
		address, name, err := directory.Authenticate(ctx, in.Username, in.Password)
		if err != nil {
			return nil, err
		}
		email, err := normalizeExternalEmail(address)
		if err != nil {
			return nil, err
		}
		u, err := s.resolveExternalUser(ctx, users, email, name)
		if err != nil {
			return nil, err
		}
		return s.issueSession(ctx, u, in.ClientIP, in.RememberMe)
	}
}
