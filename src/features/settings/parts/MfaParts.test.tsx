import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MfaEnroll } from "./MfaEnroll";
import { MfaVerify } from "./MfaVerify";
import { MfaRecoveryCodes } from "./MfaRecoveryCodes";

describe("MfaEnroll", () => {
  it("invites setup and reports the click", () => {
    const onBeginSetup = vi.fn();
    render(<MfaEnroll onBeginSetup={onBeginSetup} />);

    expect(screen.getByText("Two-factor authentication is not enabled on your account.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Set up MFA" }));
    expect(onBeginSetup).toHaveBeenCalledTimes(1);
  });
});

describe("MfaVerify", () => {
  const baseProps = {
    secret: "JBSWY3DPEHPK3PXP",
    otpauthUrl: "otpauth://totp/x",
    verifyCode: "",
    onVerifyCodeChange: vi.fn(),
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    verifying: false,
    copying: false,
    onCopySecret: vi.fn(),
    error: null as string | null,
  };

  it("renders the secret, manual-entry URL and gated confirm button", () => {
    render(<MfaVerify {...baseProps} />);

    expect(screen.getByText("JBSWY3DPEHPK3PXP")).toBeInTheDocument();
    expect(screen.getByText("otpauth://totp/x")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enable MFA" })).toBeDisabled();
  });

  it("digits-only filters the typed code", () => {
    const onVerifyCodeChange = vi.fn();
    render(<MfaVerify {...baseProps} onVerifyCodeChange={onVerifyCodeChange} />);

    fireEvent.change(screen.getByLabelText("Confirm 6-digit code"), { target: { value: "12a3b4567" } });
    expect(onVerifyCodeChange).toHaveBeenCalledWith("123456");
  });

  it("enables confirm at six digits and reports confirmation", () => {
    const onConfirm = vi.fn();
    render(<MfaVerify {...baseProps} verifyCode="123456" onConfirm={onConfirm} />);

    const confirm = screen.getByRole("button", { name: "Enable MFA" });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("shows its own error slot and cancels", () => {
    const onCancel = vi.fn();
    render(<MfaVerify {...baseProps} verifyCode="123456" error="That code isn't valid" onCancel={onCancel} />);

    expect(screen.getByRole("alert")).toHaveTextContent("That code isn't valid");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("MfaRecoveryCodes", () => {
  it("lists every code and copies on demand", () => {
    const onCopy = vi.fn();
    render(<MfaRecoveryCodes codes={["aaaa-bbbb", "cccc-dddd"]} copying={false} onCopy={onCopy} />);

    expect(screen.getByText("aaaa-bbbb")).toBeInTheDocument();
    expect(screen.getByText("cccc-dddd")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Copy all/ }));
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it("swaps the label to Copied while the copy is in flight", () => {
    render(<MfaRecoveryCodes codes={["aaaa-bbbb"]} copying onCopy={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Copied/ })).toBeInTheDocument();
  });
});
