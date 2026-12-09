import { useTranslation } from "react-i18next";
import { useBranding } from "@/hooks/use-branding";
import { customWorkspaceName, TORUS_LOGO_URL } from "@/lib/product-brand";
import { cn } from "@/lib/utils";

export function WorkspaceLogo({ className }: { className?: string }) {
	const { t } = useTranslation("auth");
	const branding = useBranding();
	const customLogo = branding?.logo_thumb_url ?? branding?.logo_url;
	if (customLogo) {
		return (
			<img
				src={customLogo}
				alt={customWorkspaceName(branding?.brand_name) ?? t("brand.logoAlt")}
				className={cn("size-8 shrink-0 object-contain", className)}
			/>
		);
	}
	return (
		<img
			src={TORUS_LOGO_URL}
			alt="Torus Digital"
			width={420}
			height={144}
			className={cn(
				"h-8 w-auto shrink-0 rounded-md bg-[#001316] px-2 py-1 object-contain",
				className,
			)}
		/>
	);
}
