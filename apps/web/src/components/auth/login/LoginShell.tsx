import type { ReactNode } from "react";
import { BrandPanel } from "./BrandPanel";
import "./login.css";

export function LoginShell({
	children,
	context,
}: {
	children: ReactNode;
	context?: ReactNode;
}) {
	return (
		<main className="sanchalan-auth">
			<BrandPanel>{context}</BrandPanel>
			<div className="sanchalan-auth-panel">
				<div className="sanchalan-auth-content">{children}</div>
			</div>
		</main>
	);
}
