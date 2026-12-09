import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { KeyRound, LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LoginShell } from "@/components/auth/login/LoginShell";
import { ChangePasswordForm } from "@/components/profile/ChangePasswordForm";
import { Button } from "@/components/ui/button";
import { isPasswordChangeRequired } from "@/lib/api-error";
import { currentUserQueryOptions, logout } from "@/lib/auth-api";

export const Route = createFileRoute("/change-password")({
	beforeLoad: async ({ context: { queryClient } }) => {
		let passwordChangeRequired = false;

		const user = await queryClient
			.fetchQuery(currentUserQueryOptions)
			.catch((err: unknown) => {
				// 403 AUTH_PASSWORD_CHANGE_REQUIRED: the user IS authenticated but
				// the backend blocks /me. Allow the page to render — this is exactly
				// where the user should be.
				if (isPasswordChangeRequired(err)) {
					passwordChangeRequired = true;
					return null;
				}
				// Any other error (401, network) → not authenticated.
				return null;
			});

		// User must change password (either from the 200 response or the 403) → stay.
		if (passwordChangeRequired || user?.must_change_password) {
			return;
		}

		// Not logged in → go to login page.
		if (!user) {
			throw redirect({ to: "/" });
		}

		// Password is already fine → go to the app.
		throw redirect({ to: "/home" });
	},
	component: ChangePasswordPage,
});

function ChangePasswordPage() {
	const { t } = useTranslation("auth");
	const router = useRouter();
	const queryClient = useQueryClient();

	const logoutMutation = useMutation({
		mutationFn: logout,
		onSettled: () => {
			queryClient.clear();
			void router.navigate({ to: "/" });
		},
	});

	return (
		<LoginShell
			context={
				<div className="mt-6 hidden max-w-sm space-y-3 text-sm text-[#b5cccd] md:block">
					<h2 className="text-xl font-semibold text-white">
						{t("changePassword.secureAccountTitle")}
					</h2>
					<p>{t("changePassword.secureAccountDesc")}</p>
					<ol className="list-decimal space-y-1 ps-5">
						<li>{t("changePassword.steps.enterTemporaryPassword")}</li>
						<li>{t("changePassword.steps.chooseStrongPassword")}</li>
						<li>{t("changePassword.steps.signInAgain")}</li>
					</ol>
				</div>
			}
		>
			<div className="sanchalan-auth-icon" aria-hidden="true">
				<KeyRound className="size-[18px]" />
			</div>
			<h1 className="sanchalan-auth-title">
				{t("changePassword.setNewPasswordTitle")}
			</h1>
			<p className="sanchalan-auth-intro">
				{t("changePassword.setNewPasswordSubtitle")}
			</p>
			<ChangePasswordForm onSuccess={() => logoutMutation.mutate()} />
			<Button
				variant="ghost"
				size="sm"
				className="mt-5 w-full gap-1.5 text-(--sea-ink-soft)"
				disabled={logoutMutation.isPending}
				onClick={() => logoutMutation.mutate()}
			>
				<LogOut className="size-3.5" />
				{logoutMutation.isPending
					? t("changePassword.signingOut")
					: t("changePassword.signOut")}
			</Button>
		</LoginShell>
	);
}
