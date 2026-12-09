import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useLoginForm } from "@/hooks/use-login-form";
import { validatePassword, validateUsername } from "@/lib/auth-validation";
import { loginOptionsQueryOptions } from "@/lib/mfa-api";
import { publicSsoProvidersQueryOptions } from "@/lib/sso-api";

import { FieldError } from "./FieldError";
import { MfaLoginSetup } from "./MfaLoginSetup";
import { SsoErrorNotice, SsoSignInButtons } from "./SsoSignIn";

const SAHAYAK_URL = "https://sahayak.torusfinancialmarkets.com/";

/** The login page's own URL, keeping where to go after signing in. */
function loginHref(redirectTo: string | undefined, admin: boolean): string {
	const params = new URLSearchParams();
	if (admin) params.set("admin", "1");
	if (redirectTo) params.set("redirect", redirectTo);
	const query = params.toString();
	return query ? `/?${query}` : "/";
}

export function LoginFormPanel({
	ssoError,
	redirectTo,
	adminSignIn = false,
}: {
	ssoError?: string;
	redirectTo?: string;
	adminSignIn?: boolean;
} = {}) {
	const { t } = useTranslation("auth");
	const { t: tCommon } = useTranslation("common");
	const [showPassword, setShowPassword] = useState(false);
	const { data: loginOptions, isPending: loadingOptions } = useQuery(
		loginOptionsQueryOptions,
	);
	const ssoOnly = loginOptions?.sso_only === true;
	const localProfile = loginOptions?.local_ad === true;
	const localAD = localProfile && !adminSignIn;
	const showPasswordForm = localAD || adminSignIn;
	const offerOtherProviders =
		!loadingOptions &&
		!localProfile &&
		!adminSignIn &&
		!loginOptions?.portal_url;
	const { form, serverError, mfaSetup, finishMfaSetup } = useLoginForm(
		redirectTo,
		localAD,
	);
	const { data: ssoProviders, isError: ssoProvidersFailed } = useQuery({
		...publicSsoProvidersQueryOptions,
		enabled: offerOtherProviders,
	});
	const showOIDC = offerOtherProviders && (ssoProviders?.length ?? 0) > 0;
	const showAdminLink =
		adminSignIn || (offerOtherProviders && (ssoOnly || showOIDC));
	const passwordToggleLabel = showPassword ? "hide" : "show";
	const validateLoginUsername = (value: string) =>
		localAD && value.trim() ? undefined : validateUsername(value, tCommon);
	const validateLoginPassword = (value: string) =>
		localAD && value ? undefined : validatePassword(value, tCommon);

	const rememberMeField = (
		<form.Field name="rememberMe">
			{(field) => (
				<div className="flex items-center justify-between">
					<Label
						htmlFor={field.name}
						className="cursor-pointer text-sm text-(--sea-ink-soft)"
					>
						{t("login.rememberMe")}
					</Label>
					<Switch
						id={field.name}
						checked={field.state.value}
						onCheckedChange={field.handleChange}
					/>
				</div>
			)}
		</form.Field>
	);

	if (mfaSetup) {
		return (
			<MfaLoginSetup
				username={mfaSetup.username}
				password={mfaSetup.password}
				onDone={finishMfaSetup}
				onCancel={() => window.location.reload()}
			/>
		);
	}

	return (
		<>
			<div className="sanchalan-auth-icon" aria-hidden="true">
				<LockKeyhole className="size-[18px]" />
			</div>
			<h1 className="sanchalan-auth-title">
				{t(
					localAD
						? "login.adTitle"
						: adminSignIn
							? "login.title"
							: "login.signIn",
				)}
			</h1>
			<p className="sanchalan-auth-intro">
				{localAD
					? t("login.adSubtitle")
					: adminSignIn
						? t("login.subtitle")
						: t("login.sahayakSubtitle")}
			</p>

			<SsoErrorNotice code={ssoError} />

			{ssoOnly && adminSignIn ? (
				<p className="mb-5 text-sm text-(--sea-ink-soft)">
					{t("login.ssoOnly.adminHint")}
				</p>
			) : null}
			{ssoOnly &&
			offerOtherProviders &&
			(ssoProvidersFailed || ssoProviders?.length === 0) ? (
				<div
					role="alert"
					className="mb-5 flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-3 text-sm text-warning"
				>
					<AlertCircle className="mt-px size-4 shrink-0" />
					<span>{t("login.ssoOnly.noProviders")}</span>
				</div>
			) : null}

			{showPasswordForm ? (
				<form
					onSubmit={(event) => {
						event.preventDefault();
						event.stopPropagation();
						form.handleSubmit();
					}}
					className="space-y-4"
				>
					<form.Field
						name="username"
						validators={{
							onBlur: ({ value }) => validateLoginUsername(value),
							onChange: ({ value }) => validateLoginUsername(value),
						}}
					>
						{(field) => (
							<div className="space-y-1.5">
								<Label
									htmlFor={field.name}
									className="text-[0.8125rem] font-semibold"
								>
									{t(localAD ? "login.adUsernameLabel" : "login.usernameLabel")}
								</Label>
								<Input
									id={field.name}
									name={field.name}
									type="text"
									autoComplete="username"
									autoCapitalize="none"
									spellCheck={false}
									placeholder={t("login.usernamePlaceholder")}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={(event) => {
										field.handleChange(event.target.value);
									}}
									className="sanchalan-auth-input"
								/>
								<FieldError
									isTouched={field.state.meta.isTouched}
									error={field.state.meta.errors[0]}
								/>
							</div>
						)}
					</form.Field>

					<form.Field
						name="password"
						validators={{
							onBlur: ({ value }) => validateLoginPassword(value),
							onChange: ({ value }) => validateLoginPassword(value),
						}}
					>
						{(field) => (
							<div className="space-y-1.5">
								<Label
									htmlFor={field.name}
									className="text-[0.8125rem] font-semibold"
								>
									{t("login.passwordLabel")}
								</Label>
								<div className="relative">
									<Input
										id={field.name}
										name={field.name}
										type={showPassword ? "text" : "password"}
										autoComplete="current-password"
										placeholder={t("login.passwordPlaceholder")}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(event) => field.handleChange(event.target.value)}
										className="sanchalan-auth-input sanchalan-auth-password"
									/>
									<button
										type="button"
										onClick={() => setShowPassword((current) => !current)}
										className="sanchalan-auth-reveal"
										aria-controls={field.name}
										aria-label={
											showPassword
												? t("login.hidePassword")
												: t("login.showPassword")
										}
									>
										{t(`login.${passwordToggleLabel}`)}
									</button>
								</div>
								<FieldError
									isTouched={field.state.meta.isTouched}
									error={field.state.meta.errors[0]}
								/>
							</div>
						)}
					</form.Field>

					{serverError && (
						<div
							role="alert"
							className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
						>
							<AlertCircle className="mt-px size-4 shrink-0" />
							<span>{serverError}</span>
						</div>
					)}

					{adminSignIn && rememberMeField}

					<form.Subscribe
						selector={(state) => ({
							username: state.values.username,
							password: state.values.password,
							isSubmitting: state.isSubmitting,
						})}
					>
						{({ username, password, isSubmitting }) => (
							<button
								type="submit"
								className="sanchalan-auth-primary mt-5"
								disabled={isSubmitting || !username.trim() || !password}
							>
								{isSubmitting ? t("login.signingIn") : t("login.signIn")}
								<ArrowRight className="size-4" aria-hidden="true" />
							</button>
						)}
					</form.Subscribe>
				</form>
			) : (
				<div className="space-y-5">
					<a
						href={loginOptions?.portal_url ?? SAHAYAK_URL}
						className="sanchalan-auth-primary"
					>
						{t("login.sahayakSignIn")}
						<ArrowRight className="size-4" aria-hidden="true" />
					</a>
					{showOIDC && rememberMeField}
				</div>
			)}

			{showOIDC && (
				<form.Subscribe selector={(state) => state.values.rememberMe}>
					{(rememberMe) => <SsoSignInButtons rememberMe={rememberMe} divider />}
				</form.Subscribe>
			)}

			{showAdminLink && (
				<p className="mt-5 text-center text-sm">
					<a
						href={loginHref(redirectTo, !adminSignIn)}
						className="font-medium text-(--sea-ink-soft) underline-offset-4 hover:text-(--sea-ink) hover:underline"
					>
						{adminSignIn
							? t(localProfile ? "login.signIn" : "login.ssoOnly.backToSso")
							: t("login.ssoOnly.adminSignIn")}
					</a>
				</p>
			)}

			<p className="sanchalan-auth-access">{t("login.employeeAccess")}</p>
		</>
	);
}
