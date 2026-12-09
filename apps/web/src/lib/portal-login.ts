import { sanitizeRedirect } from "./safe-redirect";

export function takePortalLogin() {
	const url = new URL(window.location.href);
	if (url.pathname !== "/login" || !url.searchParams.has("token")) return;

	const token = url.searchParams.get("token") ?? "";
	const redirectTo =
		sanitizeRedirect(url.searchParams.get("redirect")) ?? "/home";
	window.history.replaceState(window.history.state, "", "/login");
	return { token, redirectTo };
}

export async function finishPortalLogin({
	token,
	redirectTo,
}: NonNullable<ReturnType<typeof takePortalLogin>>) {
	let destination = "/?sso_error=portal_login_failed";
	try {
		const portalOrigin = new URL(document.referrer).origin;
		const response = await fetch("/api/v1/auth/portal/login", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Paca-Portal-Origin": portalOrigin,
			},
			body: JSON.stringify({ token }),
			referrerPolicy: "no-referrer",
			signal: AbortSignal.timeout(15000),
		});
		if (response.ok) destination = redirectTo;
	} catch {
		// The sign-in page shows the same recovery action for an invalid source
		// or failed request. The token and request body stay out of client logs.
	}
	window.location.replace(destination);
}
