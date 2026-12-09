import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LoginFormPanel } from "./LoginFormPanel";
import { LoginShell } from "./LoginShell";

const mocks = vi.hoisted(() => ({
	ssoOnly: false,
	localAD: false,
	portalURL: undefined as string | undefined,
	providers: [{ slug: "corp", display_name: "Corp SSO" }] as {
		slug: string;
		display_name: string;
	}[],
	providersFail: false,
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/lib/api-client", () => ({
	apiClient: {
		instance: {
			get: vi.fn(async (url: string) => {
				if (url === "/auth/login-options") {
					return {
						data: {
							data: {
								sso_only: mocks.ssoOnly,
								local_ad: mocks.localAD,
								portal_url: mocks.portalURL,
							},
						},
					};
				}
				if (url === "/auth/sso/providers") {
					if (mocks.providersFail) throw new Error("network");
					return { data: { data: mocks.providers } };
				}
				return { data: { data: {} } };
			}),
		},
	},
}));

function renderPanel(props: Parameters<typeof LoginFormPanel>[0] = {}) {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	return render(
		<QueryClientProvider client={client}>
			<LoginShell>
				<LoginFormPanel {...props} />
			</LoginShell>
		</QueryClientProvider>,
	);
}

beforeEach(() => {
	mocks.ssoOnly = false;
	mocks.localAD = false;
	mocks.portalURL = undefined;
	mocks.providersFail = false;
	mocks.providers = [{ slug: "corp", display_name: "Corp SSO" }];
});

describe("LoginFormPanel", () => {
	it("shows only Sahayak on the standard Sanchalan sign-in page", async () => {
		mocks.providers = [];
		renderPanel();
		expect(
			screen.getByRole("link", { name: "Continue with Sahayak" }),
		).toHaveAttribute("href", "https://sahayak.torusfinancialmarkets.com/");
		expect(await screen.findByText("Sanchalan", { exact: true })).toBeVisible();
		expect(screen.queryByLabelText(/username/i)).toBeNull();
		expect(screen.getAllByRole("link")).toHaveLength(1);
		expect(screen.getByAltText("Torus Digital")).toHaveAttribute(
			"src",
			"/torus-logo.webp",
		);
	});

	it("shows the AD credential form for the local profile", async () => {
		mocks.localAD = true;
		renderPanel();
		expect(
			await screen.findByRole("heading", {
				name: /sign in with Active Directory/i,
			}),
		).toBeInTheDocument();
		expect(screen.getByLabelText("Work username or email")).toBeInTheDocument();
		expect(
			screen.queryByRole("link", { name: "Continue with Sahayak" }),
		).toBeNull();
	});

	it("uses the configured portal as the sole employee sign-in option", async () => {
		mocks.portalURL = "https://portal.example.com";
		renderPanel();
		await waitFor(() => {
			expect(
				screen.getByRole("link", { name: "Continue with Sahayak" }),
			).toHaveAttribute("href", mocks.portalURL);
		});
		expect(screen.getAllByRole("link")).toHaveLength(1);
	});

	it("offers only SSO when the instance is SSO-only, with a link to the administrator sign-in", async () => {
		mocks.ssoOnly = true;
		renderPanel({ redirectTo: "/projects" });

		const admin = await screen.findByRole("link", {
			name: /sign in as administrator/i,
		});
		expect(admin).toHaveAttribute("href", "/?admin=1&redirect=%2Fprojects");
		expect(
			await screen.findByRole("link", { name: /continue with corp sso/i }),
		).toBeInTheDocument();
		expect(screen.queryByLabelText(/username/i)).toBeNull();
		expect(screen.queryByLabelText(/password/i)).toBeNull();
		// Remember-me still applies to the SSO session.
		expect(
			screen.getByRole("switch", { name: /keep me signed in/i }),
		).toBeInTheDocument();
	});

	it("shows the password form on the administrator sign-in, with a way back", async () => {
		mocks.ssoOnly = true;
		renderPanel({ adminSignIn: true });

		const back = await screen.findByRole("link", {
			name: /back to single sign-on/i,
		});
		expect(back).toHaveAttribute("href", "/");
		expect(screen.getByLabelText(/username/i)).toBeInTheDocument();
		expect(
			await screen.findByText(/only the default administrator account/i),
		).toBeInTheDocument();
	});

	it("says so when the instance is SSO-only but no provider is available", async () => {
		mocks.ssoOnly = true;
		mocks.providers = [];
		renderPanel();

		expect(
			await screen.findByText(/no single sign-on option is available/i),
		).toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: /sign in as administrator/i }),
		).toBeInTheDocument();
	});

	it("says so when the SSO-only provider list fails to load", async () => {
		mocks.ssoOnly = true;
		mocks.providersFail = true;
		renderPanel();

		expect(
			await screen.findByText(/no single sign-on option is available/i),
		).toBeInTheDocument();
	});
});
