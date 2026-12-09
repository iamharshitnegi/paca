import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
	PRODUCT_NAME,
	TORUS_LOGO_URL,
	TORUS_MARK_URL,
} from "@/lib/product-brand";

export function BrandPanel({ children }: { children?: ReactNode }) {
	const { t } = useTranslation("auth");

	return (
		<section className="sanchalan-auth-brand" aria-label={PRODUCT_NAME}>
			<img
				className="sanchalan-auth-logo"
				src={TORUS_LOGO_URL}
				alt="Torus Digital"
				width={420}
				height={144}
			/>
			<img
				className="sanchalan-auth-mark"
				src={TORUS_MARK_URL}
				alt=""
				width={134}
				height={137}
			/>
			<div>
				<p className="sanchalan-auth-name">{PRODUCT_NAME}</p>
				{children ?? (
					<p className="sanchalan-auth-description">
						{t("brand.workspaceDescription")}
					</p>
				)}
			</div>
		</section>
	);
}
