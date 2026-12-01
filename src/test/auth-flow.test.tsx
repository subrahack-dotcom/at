import { fireEvent, render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthForm } from "@/components/auth-form";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  setReturnTo: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  resendRegistration: vi.fn(),
  verifyRegistration: vi.fn(),
  state: {
    user: null as { id: string; name: string; email: string } | null,
    returnTo: null as string | null,
  },
}));

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
    Link: ({ children }: { children: ReactNode }) => <>{children}</>,
  };
});

vi.mock("@/lib/app-store", () => ({
  useAppStore: () => ({
    user: mocks.state.user,
    returnTo: mocks.state.returnTo,
    setReturnTo: mocks.setReturnTo,
    login: mocks.login,
    register: mocks.register,
    resendRegistration: mocks.resendRegistration,
    verifyRegistration: mocks.verifyRegistration,
  }),
}));

describe("Customer authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state.user = { id: "user-1", name: "Test User", email: "user@example.com" };
    mocks.state.returnTo = null;
  });

  it.each(["login", "register"] as const)("opens the Store after %s", async (mode) => {
    render(<AuthForm mode={mode} />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith({ to: "/store", replace: true });
    });
    expect(mocks.setReturnTo).not.toHaveBeenCalled();
  });

  it("still returns checkout users to their selected product", async () => {
    mocks.state.returnTo = "shop-bot";

    render(<AuthForm mode="login" />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith({
        to: "/store/$slug",
        params: { slug: "shop-bot" },
        replace: true,
      });
    });
    expect(mocks.setReturnTo).toHaveBeenCalledWith(null);
  });

  it("asks new customers for the emailed code and verifies it", async () => {
    mocks.state.user = null;
    mocks.register.mockResolvedValue({ verificationId: "ver-1" });
    mocks.verifyRegistration.mockResolvedValue(null);
    const view = render(<AuthForm mode="register" />);

    fireEvent.change(view.getByLabelText("Full name"), { target: { value: "Test User" } });
    fireEvent.change(view.getByLabelText("Email"), { target: { value: "user@example.com" } });
    fireEvent.change(view.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.click(view.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(view.getByLabelText("Verification code")).toBeInTheDocument());
    fireEvent.change(view.getByLabelText("Verification code"), { target: { value: "123456" } });
    fireEvent.click(view.getByRole("button", { name: "Verify and create account" }));
    await waitFor(() => expect(mocks.verifyRegistration).toHaveBeenCalledWith("ver-1", "123456"));
  });
});
