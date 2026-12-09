package sso

import (
	"context"
	"errors"
	"testing"

	domainauth "github.com/Paca-AI/api/internal/domain/auth"
)

type directoryAuthenticatorFunc func(context.Context, string, string) (string, string, error)

func (f directoryAuthenticatorFunc) Authenticate(ctx context.Context, username, password string) (string, string, error) {
	return f(ctx, username, password)
}

func TestADLogin_ProvisionsAndReusesAccount(t *testing.T) {
	t.Parallel()
	users, sessions := newFakeUsers(), &fakeSessions{}
	svc := &Service{users: users, creator: fakeCreator{users}, sessions: sessions}
	displayName := "Employee Name"
	directory := directoryAuthenticatorFunc(func(_ context.Context, _ string, password string) (string, string, error) {
		if password != "test-password" {
			return "", "", domainauth.ErrInvalidCredentials
		}
		return "EMPLOYEE@example.com", displayName, nil
	})
	login := svc.ADLogin(externalUserLookupFunc(users.FindByEmail), directory)
	in := domainauth.LoginInput{Username: "employee", Password: "incorrect"}
	if _, err := login(t.Context(), in); !errors.Is(err, domainauth.ErrInvalidCredentials) {
		t.Fatalf("invalid password returned %v", err)
	}
	if len(users.byID) != 0 || sessions.issuedFor != nil {
		t.Fatal("an unsuccessful directory bind created a user or session")
	}
	in.Password = "test-password"
	if _, err := login(t.Context(), in); err != nil {
		t.Fatal(err)
	}
	first := sessions.issuedFor
	if first == nil || first.FullName != "Employee Name" || first.Email == nil || *first.Email != "employee@example.com" {
		t.Fatal("expected a new Paca user with the directory name and email")
	}
	in.Username = "employee@example.com"
	displayName = "Updated Name"
	if _, err := login(t.Context(), in); err != nil {
		t.Fatal(err)
	}
	if sessions.issuedFor.ID != first.ID || sessions.issuedFor.FullName != first.FullName || len(users.byID) != 1 {
		t.Fatal("expected both directory identifiers to use the same Paca account")
	}
}
