package handler

import (
	"context"
	"net/http"
	"strings"

	"github.com/Paca-AI/api/internal/apierr"
	domainauth "github.com/Paca-AI/api/internal/domain/auth"
	"github.com/Paca-AI/api/internal/transport/http/dto"
	"github.com/Paca-AI/api/internal/transport/http/middleware"
	"github.com/Paca-AI/api/internal/transport/http/presenter"
)

// WithADLogin installs the directory login for the development profile.
func (h *AuthHandler) WithADLogin(login func(context.Context, domainauth.LoginInput) (*domainauth.TokenPair, error)) {
	h.adLogin = login
}

// ADLogin verifies a directory password and writes the standard Paca session cookies.
func (h *AuthHandler) ADLogin(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if h.adLogin == nil {
		http.NotFound(w, r)
		return
	}
	if site := r.Header.Get("Sec-Fetch-Site"); site != "" && site != "same-origin" {
		presenter.Error(w, r, domainauth.ErrInvalidCredentials)
		return
	}
	var req dto.LoginRequest
	r.Body = http.MaxBytesReader(w, r.Body, 16*1024)
	if !middleware.BindJSON(w, r, &req) {
		return
	}
	if strings.TrimSpace(req.Username) == "" || req.Password == "" {
		presenter.Error(w, r, apierr.New(apierr.CodeBadRequest, "username and password are required"))
		return
	}
	pair, err := h.adLogin(r.Context(), domainauth.LoginInput{
		Username:   req.Username,
		Password:   req.Password,
		RememberMe: req.RememberMe,
		ClientIP:   middleware.ClientIP(r),
	})
	if err != nil {
		presenter.Error(w, r, err)
		return
	}
	h.setTokenCookies(w, r, pair, pair.RefreshTTL)
	presenter.OK(w, r, map[string]any{"message": "logged in"})
}
