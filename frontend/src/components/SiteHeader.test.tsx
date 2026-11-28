import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { productName } from "./ProductWordmark";
import { SiteHeader } from "./SiteHeader";

vi.mock("src/components", () => ({
	LocalePicker: () => null,
	NavLink: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
	ThemeSwitcher: () => null,
}));
vi.mock("src/context", () => ({ useAuthState: () => ({ logout: vi.fn() }) }));
vi.mock("src/hooks", () => ({ useUser: () => ({}) }));
vi.mock("src/locale", () => ({ T: () => null }));
vi.mock("src/modals", () => ({
	showChangePasswordModal: vi.fn(),
	showTwoFactorModal: vi.fn(),
	showUserModal: vi.fn(),
}));

afterEach(cleanup);

it("keeps the full-color Japka navbar logo out of Tabler's dark-mode filter", () => {
	render(<SiteHeader />);

	const homeLink = screen.getByRole("link", { name: productName });
	const logo = within(homeLink).getByAltText("");
	expect(homeLink).toHaveAttribute("href", "/");
	expect(logo).toHaveAttribute("src", "/images/japka-icon.png");
	expect(logo.closest(".navbar-brand-autodark")).toBeNull();
});
