package handler

import (
	"context"
	"net/http"

	"github.com/Paca-AI/api/internal/apierr"
	domainauth "github.com/Paca-AI/api/internal/domain/auth"
	"github.com/Paca-AI/api/internal/transport/http/middleware"
	"github.com/Paca-AI/api/internal/transport/http/presenter"
)

// WithPortalLogin configures the optional company portal handoff.
func (h *SSOHandler) WithPortalLogin(
	origin string,
	login func(context.Context, string, string) (*domainauth.TokenPair, error),
) *SSOHandler {
	h.portalOrigin = origin
	h.portalLogin = login
	return h
}

// PortalLogin exchanges a signed portal assertion for Paca session cookies.
func (h *SSOHandler) PortalLogin(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if h.portalLogin == nil {
		http.NotFound(w, r)
		return
	}
	// The browser POST originates on Paca. Its custom header comes from the
	// landing document's referrer, which binds the navigation to the portal.
	if r.Header.Get("Sec-Fetch-Site") != "same-origin" || r.Header.Get("X-Paca-Portal-Origin") != h.portalOrigin {
		presenter.Error(w, r, domainauth.ErrInvalidCredentials)
		return
	}
	var req struct {
		Token string `json:"token"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16*1024)
	if !middleware.BindJSON(w, r, &req) {
		return
	}
	if req.Token == "" || len(req.Token) > 8192 {
		presenter.Error(w, r, apierr.New(apierr.CodeBadRequest, "a portal token is required"))
		return
	}
	pair, err := h.portalLogin(r.Context(), req.Token, middleware.ClientIP(r))
	if err != nil {
		presenter.Error(w, r, err)
		return
	}
	h.auth.setTokenCookies(w, r, pair, pair.RefreshTTL)
	w.WriteHeader(http.StatusNoContent)
}
