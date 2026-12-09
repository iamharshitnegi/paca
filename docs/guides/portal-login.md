# Company portal sign-in

The portal authenticates an employee using its existing login flow. When the employee selects the workspace tile, the portal backend signs a short-lived JWT and sends the browser to Sanchalan. Sanchalan redeems it once and sets its normal HttpOnly session cookies.

The Sanchalan sign-in page shows **Continue with Sahayak** by default. The button opens Sahayak, where the employee can select the workspace tile. A configured portal uses `PORTAL_LOGIN_ORIGIN` as the destination. Administrators can open the password form at `/?admin=1`.

```mermaid
sequenceDiagram
    actor Employee
    participant Portal as Company portal
    participant Web as Sanchalan web app
    participant API as Sanchalan API
    participant Cache as Valkey
    participant DB as PostgreSQL

    Employee->>Portal: Sign in, then select the workspace tile
    Portal->>Portal: Verify active session and sign a Sanchalan JWT
    Portal-->>Employee: Redirect to /login?token=...
    Employee->>Web: Open the handoff URL
    Web->>Web: Remove credential from browser history
    Web->>API: POST /api/v1/auth/portal/login with token and portal origin
    API->>API: Validate browser origin, signature, issuer, audience and expiry
    API->>Cache: Atomically mark the token as used until expiry
    API->>DB: Resolve corporate email or create a default-role user
    API->>API: Apply login IP policy and issue Sanchalan session
    API->>Cache: Record the Sanchalan session
    API-->>Web: Set authentication cookies
    Web-->>Employee: Open Sanchalan home or requested in-app page
```

Invalid, expired or previously used assertions fail the exchange. The employee can select the workspace tile again from the portal to get a fresh assertion.

## Configure Sanchalan

Use HTTPS in production and set `COOKIE_SECURE=true`. Store the new signing secret in the portal backend and Sanchalan API only. In Docker Compose, set these values in the deployment `.env` and recreate the API container with your patched images.

| Setting | Value |
| --- | --- |
| `PORTAL_JWT_SECRET` | Separate, randomly generated secret of at least 32 bytes. Leave empty to disable portal sign-in. |
| `PORTAL_LOGIN_ORIGIN` | Exact origin the employee's browser leaves, such as `https://sahayak.torusfinancialmarkets.com`. Include a non-default port if used. |
| `PORTAL_JWT_ISSUER` | `torus-company-portal` by default. Match the portal's `iss`. |
| `PORTAL_JWT_AUDIENCE` | `torus-paca` by default. Use the same value in the portal's `aud`. |

On Kubernetes, create a Secret in the Sanchalan namespace with a `PORTAL_JWT_SECRET` key. Set `api.portalLogin.existingSecret` to its name and `api.portalLogin.origin` to the portal origin. The Helm values also expose `issuer` and `audience` under `api.portalLogin`.

## Configure the portal tile

1. Route the tile to a portal backend endpoint. Check that the employee's portal session and account are active, apply the company's sign-in policy, and obtain their corporate email from the authenticated identity.
2. Sign a fresh `HS256` JWT using the Sanchalan-specific secret. Use the configured issuer and audience, a corporate `email`, an `exp` Unix timestamp in seconds, and a unique `jti` per click. Include `iat` and optionally `username` for the initial display name. A 60-second token lifetime gives the browser time to complete the exchange.
3. Redirect the browser to `https://sanchalan.example.com/login?token=<URL-encoded-JWT>`. The optional `redirect` parameter accepts a URL-encoded Sanchalan path. Configure the portal navigation to send its origin as the referrer, for example with `Referrer-Policy: strict-origin`. The exchange expects a browser launch from that portal origin.

Sanchalan uses the email to resolve an existing account case-insensitively. Existing roles and memberships are preserved. First-time users receive Sanchalan's configured default global role. Deleted accounts, ambiguous matches and the bootstrap administrator are refused. The JWT's `role` and `user_id` fields are ignored. Protect and verify the corporate email at the portal because Sanchalan trusts it for account matching.

Each handoff token is single use across API replicas. Its expiry limits the exchange window. The resulting session follows Sanchalan's ordinary non-remembered session policy, including refresh and revocation. Configure any additional ingress, load balancer or portal logging to redact the token query parameter and redirect location. The bundled gateway skips access logs for `/login`, and the web server serves the handoff page with `Cache-Control: no-store` and `Referrer-Policy: no-referrer`.

The portal handles the employee's second factor under its company sign-in policy. Sanchalan still applies its login IP policy. Sanchalan's **SSO-only sign-in** setting continues to require an enabled OIDC provider.

The integration is a patch to the API and web app. Build and deploy both patched images together. Keep the patch in your release branch and apply it to new upstream versions until the integration is upstreamed. [System architecture](../architecture/overview.md)

## Local Active Directory sign-in

Copy `deploy/.env.dev.example` to `deploy/.env.dev` if you have not created it yet. Add the following settings to `deploy/.env.dev` using your current directory connection details.

```dotenv
PROFILE=local
PACA_DEV_BIND_ADDRESS=127.0.0.1
LDAP_URL=ldaps://ad.example.com:636
LDAP_BIND_DN=service-account@example.com
LDAP_BIND_PASSWORD='replace-with-current-bind-password'
LDAP_BASE_DN=DC=example,DC=com
```

If AD uses a private certificate authority, save its PEM certificate to `services/api/tmp/torus-ad-ca.pem` and set `LDAP_CA_FILE=/workspace/tmp/torus-ad-ca.pem` for Docker Compose. The API can also use its system certificate store. The Sanchalan API needs network and DNS access to the directory, such as access through the company VPN.

For temporary local testing, `LDAP_SKIP_TLS_VERIFY=true` disables LDAPS server certificate verification in `ENV=development` with `PROFILE=local`. The default is `false`. With verification disabled, a server impersonating AD could receive the bind and employee credentials.

```bash
docker compose --env-file deploy/.env.dev -f deploy/docker-compose.dev.yml up -d --build
```

Open `http://localhost:3000/` and enter your AD username or corporate email and password. Sanchalan searches for the directory entry and validates the password against AD. It uses the directory `mail` value, or its `userPrincipalName` when `mail` is empty, to find or create the Sanchalan account. Both the local AD and Sahayak flows create first-time users automatically with the configured default Sanchalan role. Existing permissions are preserved.

The AD form and endpoint are available in development with `PROFILE=local`. The local form uses AD as its credential check and applies Sanchalan's login IP policy. The deployed environment offers Sahayak for employee sign-in.
