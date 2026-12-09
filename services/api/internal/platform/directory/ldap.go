package directory

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/go-ldap/ldap/v3"

	"github.com/Paca-AI/api/internal/config"
	domainauth "github.com/Paca-AI/api/internal/domain/auth"
)

const loginTimeout = 10 * time.Second

// LDAP authenticates against Active Directory over LDAPS.
type LDAP struct {
	config  config.LDAPConfig
	address string
	tls     *tls.Config
}

// NewLDAP prepares a directory client without contacting the server.
func NewLDAP(cfg config.LDAPConfig) (*LDAP, error) {
	u, err := url.Parse(cfg.URL)
	if err != nil || u.Scheme != "ldaps" || u.Hostname() == "" || u.User != nil ||
		u.RawQuery != "" || u.Fragment != "" || u.Path != "" && u.Path != "/" {
		return nil, errors.New("LDAP_URL must be an ldaps:// server URL")
	}
	if cfg.BindDN == "" || cfg.BindPassword == "" || cfg.BaseDN == "" {
		return nil, errors.New("the local profile requires LDAP_BIND_DN, LDAP_BIND_PASSWORD and LDAP_BASE_DN")
	}
	if _, err := ldap.ParseDN(cfg.BaseDN); err != nil {
		return nil, errors.New("LDAP_BASE_DN must be a valid distinguished name")
	}
	tlsConfig := &tls.Config{
		MinVersion: tls.VersionTLS12,
		ServerName: u.Hostname(),
		// Set only by an explicit opt-in under the local development profile.
		InsecureSkipVerify: cfg.SkipTLSVerify,
	}
	if cfg.CAFile != "" {
		roots, err := x509.SystemCertPool()
		if err != nil {
			return nil, fmt.Errorf("load system certificates: %w", err)
		}
		pem, err := os.ReadFile(cfg.CAFile)
		if err != nil {
			return nil, fmt.Errorf("read LDAP_CA_FILE: %w", err)
		}
		if !roots.AppendCertsFromPEM(pem) {
			return nil, errors.New("LDAP_CA_FILE must contain a PEM certificate")
		}
		tlsConfig.RootCAs = roots
	}
	port := u.Port()
	if port == "" {
		port = "636"
	}
	return &LDAP{config: cfg, address: net.JoinHostPort(u.Hostname(), port), tls: tlsConfig}, nil
}

// Authenticate returns the corporate email and display name after a user bind.
func (d *LDAP) Authenticate(ctx context.Context, username, password string) (string, string, error) {
	username = strings.TrimSpace(username)
	if username == "" || len(username) > 320 || password == "" {
		return "", "", domainauth.ErrInvalidCredentials
	}
	ctx, cancel := context.WithTimeout(ctx, loginTimeout)
	defer cancel()
	dialer := tls.Dialer{Config: d.tls}
	transport, err := dialer.DialContext(ctx, "tcp", d.address)
	if err != nil {
		return "", "", fmt.Errorf("connect to Active Directory: %w", err)
	}
	conn := ldap.NewConn(transport, true)
	conn.Start()
	defer conn.Close()
	deadline, _ := ctx.Deadline()
	if err := transport.SetDeadline(deadline); err != nil {
		return "", "", fmt.Errorf("set Active Directory connection deadline: %w", err)
	}
	if err := conn.Bind(d.config.BindDN, d.config.BindPassword); err != nil {
		return "", "", fmt.Errorf("bind Active Directory search account: %w", err)
	}
	value := ldap.EscapeFilter(username)
	filter := "(&(objectCategory=person)(objectClass=user)(|(sAMAccountName=" + value +
		")(userPrincipalName=" + value + ")(mail=" + value + ")))"
	result, err := conn.Search(ldap.NewSearchRequest(
		d.config.BaseDN, ldap.ScopeWholeSubtree, ldap.NeverDerefAliases, 2, 5, false,
		filter, []string{"mail", "userPrincipalName", "displayName", "sAMAccountName"}, nil,
	))
	if ldap.IsErrorWithCode(err, ldap.LDAPResultSizeLimitExceeded) {
		return "", "", domainauth.ErrInvalidCredentials
	}
	if err != nil {
		return "", "", fmt.Errorf("search Active Directory for employee: %w", err)
	}
	if len(result.Entries) != 1 || result.Entries[0].DN == "" {
		return "", "", domainauth.ErrInvalidCredentials
	}
	user := result.Entries[0]
	if err := conn.Bind(user.DN, password); err != nil {
		if ldap.IsErrorWithCode(err, ldap.LDAPResultInvalidCredentials) {
			return "", "", domainauth.ErrInvalidCredentials
		}
		return "", "", fmt.Errorf("verify Active Directory password: %w", err)
	}
	name := user.GetAttributeValue("displayName")
	if name == "" {
		name = user.GetAttributeValue("sAMAccountName")
	}
	email := user.GetAttributeValue("mail")
	if email == "" {
		email = user.GetAttributeValue("userPrincipalName")
	}
	return email, name, nil
}
