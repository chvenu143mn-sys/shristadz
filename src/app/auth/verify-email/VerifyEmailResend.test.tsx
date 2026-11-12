import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VerifyEmailResend } from "./VerifyEmailResend";
import { resendVerificationEmail } from "@/lib/supabase/actions";

vi.mock("@/lib/supabase/actions", () => ({
  resendVerificationEmail: vi.fn(),
}));

const mockedResend = vi.mocked(resendVerificationEmail);

beforeEach(() => {
  mockedResend.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("VerifyEmailResend", () => {
  it("submits and shows the success state only when the request is accepted", async () => {
    mockedResend.mockResolvedValue({ success: true });
    render(<VerifyEmailResend initialEmail="me@example.com" />);

    fireEvent.click(screen.getByRole("button", { name: "Resend verification email" }));
    expect(mockedResend).toHaveBeenCalledTimes(1);
    // server action call receives FormData
    const [, fd] = mockedResend.mock.calls[0];
    expect(String((fd as FormData).get("email"))).toBe("me@example.com");

    await waitFor(() => {
      expect(screen.getByText(/Verification email sent successfully/)).toBeInTheDocument();
    });
    expect(screen.getByText(/me@example.com/)).toBeInTheDocument();
  });

  it("shows an error state when the request fails", async () => {
    mockedResend.mockResolvedValue({ error: "Unable to send verification email. Please try again." });
    render(<VerifyEmailResend />);

    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "a@b.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Resend verification email" }));

    await waitFor(() => {
      expect(screen.getByText("Unable to send verification email. Please try again.")).toBeInTheDocument();
    });
    expect(screen.queryByText(/Verification email sent successfully/)).not.toBeInTheDocument();
  });

  it("enforces the cooldown after a successful send", async () => {
    mockedResend.mockResolvedValue({ success: true });
    render(<VerifyEmailResend />);

    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "a@b.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Resend verification email" }));
    await waitFor(() => expect(screen.getByText(/Verification email sent successfully/)).toBeInTheDocument());

    const resend = screen.getByRole("button", { name: /Resend in \d+s/ });
    expect(resend).toBeDisabled();
  });
});
