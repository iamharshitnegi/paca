import { afterEach, describe, expect, it } from "vitest";
import { takePortalLogin } from "./portal-login";

describe("takePortalLogin", () => {
	afterEach(() => window.history.replaceState(null, "", "/"));

	it("removes the handoff from history and keeps a local destination", () => {
		window.history.replaceState(
			{ state: true },
			"",
			"/login?token=sample.jwt&user=ignored&redirect=%2Fprojects%2F123",
		);
		expect(takePortalLogin()).toEqual({
			token: "sample.jwt",
			redirectTo: "/projects/123",
		});
		expect(window.location.search).toBe("");
		expect(window.history.state).toEqual({ state: true });
		expect(takePortalLogin()).toBeUndefined();
	});

	it("lands on home when the supplied destination is external", () => {
		window.history.replaceState(
			null,
			"",
			"/login?token=sample.jwt&redirect=https%3A%2F%2Fother.example.com",
		);
		expect(takePortalLogin()?.redirectTo).toBe("/home");
	});
});
