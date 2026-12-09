import { createFileRoute, Link } from "@tanstack/react-router";
import { KeyRound, PartyPopper } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LoginShell } from "@/components/auth/login/LoginShell";
import { SetPasswordForm } from "@/components/auth/SetPasswordForm";

export const Route = createFileRoute("/set-password")({
	validateSearch: (search: Record<string, unknown>) => ({
		token: typeof search.token === "string" ? search.token : "",
	}),
	component: SetPasswordPage,
});

function SetPasswordPage() {
	const { t } = useTranslation("auth");
	const { token } = Route.useSearch();
	const [state, setState] = useState<"form" | "success" | "invalid">(
		token ? "form" : "invalid",
	);
	const invalid = state === "invalid";

	return (
		<LoginShell>
			<div className="sanchalan-auth-icon" aria-hidden="true">
				{state === "success" ? (
					<PartyPopper className="size-[18px]" />
				) : (
					<KeyRound className="size-[18px]" />
				)}
			</div>
			<h1 className="sanchalan-auth-title">
				{t(invalid ? "setPassword.invalidTokenTitle" : "setPassword.title")}
			</h1>
			{state === "form" ? (
				<>
					<p className="sanchalan-auth-intro">{t("setPassword.subtitle")}</p>
					<SetPasswordForm
						token={token}
						onSuccess={() => setState("success")}
						onInvalidToken={() => setState("invalid")}
					/>
				</>
			) : (
				<>
					<p className="sanchalan-auth-intro">
						{t(
							invalid ? "setPassword.invalidTokenDesc" : "setPassword.success",
						)}
					</p>
					<Link to="/" className="sanchalan-auth-primary">
						{t(
							invalid
								? "setPassword.backToLogin"
								: "setPassword.actions.goToLogin",
						)}
					</Link>
				</>
			)}
		</LoginShell>
	);
}
