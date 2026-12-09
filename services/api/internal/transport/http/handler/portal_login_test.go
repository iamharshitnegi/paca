package handler_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	domainauth "github.com/Paca-AI/api/internal/domain/auth"
	"github.com/Paca-AI/api/internal/transport/http/handler"
)

func TestPortalLoginCookies(t *testing.T) {
	t.Parallel()
	const origin = "https://portal.example.com"
	for _, tc := range []struct {
		name, site, referrer string
		status               int
	}{
		{"portal launch", "same-origin", origin, http.StatusNoContent},
		{"foreign launch", "same-origin", "https://unexpected.example.com", http.StatusUnauthorized},
		{"cross-site post", "cross-site", origin, http.StatusUnauthorized},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			cookies := testCookieConfig
			cookies.Secure = true
			h := handler.NewSSOHandler(nil, handler.NewAuthHandler(nil, cookies), "https://paca.example.com")
			h.WithPortalLogin(origin, func(_ context.Context, token, _ string) (*domainauth.TokenPair, error) {
				if token != "signed-token" || tc.status != http.StatusNoContent {
					t.Fatal("unexpected portal exchange")
				}
				return &domainauth.TokenPair{AccessToken: "access", RefreshToken: "refresh", RefreshTTL: time.Hour}, nil
			})
			w := httptest.NewRecorder()
			r := httptest.NewRequest(http.MethodPost, "/api/v1/auth/portal/login", strings.NewReader(`{"token":"signed-token"}`))
			r.Header.Set("Sec-Fetch-Site", tc.site)
			r.Header.Set("X-Paca-Portal-Origin", tc.referrer)
			h.PortalLogin(w, r)
			if w.Code != tc.status {
				t.Fatalf("status = %d, want %d", w.Code, tc.status)
			}
			result := w.Result()
			defer result.Body.Close()
			count := 0
			for _, cookie := range result.Cookies() {
				if cookie.Name == "access_token" || cookie.Name == "refresh_token" {
					count++
					if !cookie.HttpOnly || !cookie.Secure {
						t.Fatalf("cookie %q must be HttpOnly and Secure", cookie.Name)
					}
				}
			}
			if tc.status == http.StatusNoContent && count != 2 || tc.status != http.StatusNoContent && count != 0 {
				t.Fatalf("unexpected number of authentication cookies: %d", count)
			}
		})
	}
}
