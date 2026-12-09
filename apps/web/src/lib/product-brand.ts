export const PRODUCT_NAME = "Sanchalan";
export const TORUS_LOGO_URL = "/torus-logo.webp";
export const TORUS_MARK_URL = "/torus-favicon.svg";
export const PRODUCT_REPO_URL = "https://github.com/iamharshitnegi/paca";
export const PRODUCT_RAW_URL =
	"https://raw.githubusercontent.com/iamharshitnegi/paca/master";

export function customWorkspaceName(name: string | null | undefined) {
	const label = name?.trim();
	return label && label.toLowerCase() !== "paca" ? label : undefined;
}
