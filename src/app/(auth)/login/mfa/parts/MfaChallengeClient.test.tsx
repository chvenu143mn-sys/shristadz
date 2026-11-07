/** @vitest-environment jsdom */
import { StrictMode } from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MfaChallengeClient } from "./MfaChallengeClient";

const { replaceMock, refreshMock, toastMock, sendEmailMfaCodeMock, verifyMfaChallengeMock, abandonMfaChallengeMock } =
  vi.hoisted(() => ({
    replaceMock: vi.fn(),
    refreshMock: vi.fn(),
    toastMock: vi.fn(),
    sendEmailMfaCodeMock: vi.fn(),
    verifyMfaChallengeMock: vi.fn(),
    abandonMfaChallengeMock: vi.fn(),
  }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, refresh: refreshMock }),
}));

vi.mock("@/lib/ui/Toast", () => ({
  useToast: () => ({ toast: toastMock }),
}));

vi.mock("@/lib/supabase/mfa-actions", () => ({
  sendEmailMfaCode: sendEmailMfaCodeMock,
  verifyMfaChallenge: verifyMfaChallengeMock,
  abandonMfaChallenge: abandonMfaChallengeMock,
}));

type Props = {
  redirectTo: string;
  emailEnabled: boolean;
  totpEnabled: boolean;
  email: string | null;
};

const baseProps: Props = {
  redirectTo: "/feed",
  emailEnabled: false,
  totpEnabled: true,
  email: "user@example.com",
};

function renderMfa(overrides: Partial<Props> = {}) {
  return render(<MfaChallengeClient {...baseProps} {...overrides} />);
}

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  sendEmailMfaCodeMock.mockResolvedValue({});
  verifyMfaChallengeMock.mockResolvedValue({});
  abandonMfaChallengeMock.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("MfaChallengeClient code input", () => {
  it("keeps only digits and caps the OTP at six characters", () => {
    renderMfa();
    const input = screen.getByLabelText("Verification code");
    fireEvent.change(input, { target: { value: "12a34b" } });
    expect(input).toHaveValue("1234");
    fireEvent.change(input, { target: { value: "9876543210" } });
    expect(input).toHaveValue("987654");
  });

  it("keeps word characters and hyphens and caps backup codes at 24 characters", () => {
    renderMfa();
    fireEvent.click(screen.getByRole("button", { name: /use a backup code/i }));
    const input = screen.getByLabelText("Recovery code");
    fireEvent.change(input, { target: { value: "AB!cd ef-gh" } });
    expect(input).toHaveValue("ABcdef-gh");
    fireEvent.change(input, { target: { value: "a".repeat(30) } });
    expect(input).toHaveValue("a".repeat(24));
  });

  it("clears the entered code when toggling between OTP and backup mode", () => {
    renderMfa();
    const otpInput = screen.getByLabelText("Verification code");
    fireEvent.change(otpInput, { target: { value: "123456" } });
    expect(otpInput).toHaveValue("123456");

    fireEvent.click(screen.getByRole("button", { name: /use a backup code/i }));
    expect(screen.getByLabelText("Recovery code")).toHaveValue("");

    fireEvent.change(screen.getByLabelText("Recovery code"), { target: { value: "abcd1234" } });
    fireEvent.click(screen.getByRole("button", { name: /use a 6-digit code instead/i }));
    expect(screen.getByLabelText("Verification code")).toHaveValue("");
  });

  it("keeps verify disabled until six characters are entered", () => {
    renderMfa();
    const submit = screen.getByRole("button", { name: "Verify and continue" });
    const input = screen.getByLabelText("Verification code");
    expect(submit).toBeDisabled();
    fireEvent.change(input, { target: { value: "12345" } });
    expect(submit).toBeDisabled();
    fireEvent.change(input, { target: { value: "123456" } });
    expect(submit).toBeEnabled();
  });

  it("applies the same six-character gate in backup mode", () => {
    renderMfa();
    fireEvent.click(screen.getByRole("button", { name: /use a backup code/i }));
    const submit = screen.getByRole("button", { name: "Verify and continue" });
    const input = screen.getByLabelText("Recovery code");
    expect(submit).toBeDisabled();
    fireEvent.change(input, { target: { value: "abcde" } });
    expect(submit).toBeDisabled();
    fireEvent.change(input, { target: { value: "abcdef" } });
    expect(submit).toBeEnabled();
  });
});

describe("MfaChallengeClient send flow", () => {
  it("auto-sends exactly one code on mount even under StrictMode double-effects", async () => {
    render(
      <StrictMode>
        <MfaChallengeClient {...baseProps} emailEnabled totpEnabled={false} />
      </StrictMode>
    );
    await act(async () => {});
    expect(sendEmailMfaCodeMock).toHaveBeenCalledTimes(1);
  });

  it("does not auto-send or render the resend row when email OTP is disabled", async () => {
    renderMfa({ emailEnabled: false });
    await act(async () => {});
    expect(sendEmailMfaCodeMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /email me a code/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /resend code/i })).not.toBeInTheDocument();
  });

  it("arms a 60s cooldown after a successful send, counts it down, and offers resend at zero", async () => {
    vi.useFakeTimers();
    renderMfa({ emailEnabled: true, totpEnabled: false });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(sendEmailMfaCodeMock).toHaveBeenCalledTimes(1);
    expect(toastMock).toHaveBeenCalledWith("Code sent - check your email");
    expect(screen.getByText("60s")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByText("59s")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(59_000);
    });
    const resend = screen.getByRole("button", { name: "Resend code" });
    expect(resend).toBeInTheDocument();

    fireEvent.click(resend);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(sendEmailMfaCodeMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText("60s")).toBeInTheDocument();
  });

  it("keeps the request button and skips the cooldown when a non-rate-limit send fails", async () => {
    sendEmailMfaCodeMock.mockResolvedValueOnce({ error: "We couldn't send the code. Try again." });
    renderMfa({ emailEnabled: true, totpEnabled: false });
    await act(async () => {});

    expect(toastMock).toHaveBeenCalledWith("We couldn't send the code. Try again.");
    expect(screen.getByRole("button", { name: /email me a code/i })).toBeInTheDocument();
    expect(screen.queryByText(/resend code in/i)).not.toBeInTheDocument();
  });

  it("backs off into the countdown when the server rate-limits the send", async () => {
    sendEmailMfaCodeMock.mockResolvedValueOnce({
      error: "Too many codes requested. Wait a few minutes and try again.",
      cooldown: true,
    });
    renderMfa({ emailEnabled: true, totpEnabled: false });
    await act(async () => {});

    expect(toastMock).toHaveBeenCalledWith("Too many codes requested. Wait a few minutes and try again.");
    expect(screen.getByText(/resend code in/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /email me a code/i })).not.toBeInTheDocument();
  });

  it("recovers the resend button when the send action rejects outright", async () => {
    sendEmailMfaCodeMock.mockRejectedValueOnce(new Error("network down"));
    renderMfa({ emailEnabled: true, totpEnabled: false });
    await act(async () => {});

    expect(toastMock).toHaveBeenCalledWith("Something went wrong. Try again.");
    expect(screen.getByRole("button", { name: /email me a code/i })).toBeInTheDocument();
  });

  it("skips auto-send and resumes the countdown when a code was already sent in this tab", async () => {
    sessionStorage.setItem("getnayi-mfa-last-sent", String(Date.now()));
    renderMfa({ emailEnabled: true, totpEnabled: false });
    await act(async () => {});

    expect(sendEmailMfaCodeMock).not.toHaveBeenCalled();
    expect(screen.getByText(/resend code in/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /sending your code/i })).not.toBeInTheDocument();
  });

  it("offers resend without re-sending when the last send is past the cooldown but inside the lock window", async () => {
    sessionStorage.setItem("getnayi-mfa-last-sent", String(Date.now() - 70_000));
    renderMfa({ emailEnabled: true, totpEnabled: false });
    await act(async () => {});

    expect(sendEmailMfaCodeMock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Resend code" })).toBeInTheDocument();
  });

  it("sends the visitor to /login when the pending session is gone", async () => {
    sendEmailMfaCodeMock.mockResolvedValueOnce({ signedOut: true });
    renderMfa({ emailEnabled: true, totpEnabled: false });
    await act(async () => {});

    expect(replaceMock).toHaveBeenCalledWith("/login");
  });

  it("still leaves the screen when abandoning the ticket fails", async () => {
    abandonMfaChallengeMock.mockRejectedValueOnce(new Error("network down"));
    renderMfa();
    fireEvent.click(screen.getByRole("button", { name: /use a different account/i }));
    await act(async () => {});

    expect(replaceMock).toHaveBeenCalledWith("/login");
    expect(refreshMock).toHaveBeenCalled();
  });
});

describe("MfaChallengeClient verify + header copy", () => {
  it("submits the entered code and navigates on success", async () => {
    verifyMfaChallengeMock.mockResolvedValueOnce({ success: true, redirectTo: "/feed" });
    renderMfa();
    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });

    fireEvent.click(screen.getByRole("button", { name: "Verify and continue" }));
    await act(async () => {});

    expect(verifyMfaChallengeMock).toHaveBeenCalledTimes(1);
    const formData = verifyMfaChallengeMock.mock.calls[0][1] as FormData;
    expect(formData.get("code")).toBe("123456");
    expect(formData.get("redirect")).toBe("/feed");
    expect(toastMock).toHaveBeenCalledWith("You're verified");
    expect(replaceMock).toHaveBeenCalledWith("/feed");
    expect(refreshMock).toHaveBeenCalled();
  });

  it("renders the server error in an alert when verification fails", async () => {
    verifyMfaChallengeMock.mockResolvedValueOnce({ error: "That code isn't valid" });
    renderMfa();
    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });

    fireEvent.click(screen.getByRole("button", { name: "Verify and continue" }));
    await act(async () => {});

    expect(screen.getByRole("alert")).toHaveTextContent("That code isn't valid");
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("shows a friendly error when the verify action rejects outright", async () => {
    verifyMfaChallengeMock.mockRejectedValueOnce(new Error("network down"));
    renderMfa();
    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });

    fireEvent.click(screen.getByRole("button", { name: "Verify and continue" }));
    await act(async () => {});

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("hides a stale server error when switching between code and backup modes", async () => {
    verifyMfaChallengeMock.mockResolvedValueOnce({ error: "That code isn't valid" });
    renderMfa();
    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify and continue" }));
    await act(async () => {});
    expect(screen.getByRole("alert")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /use a backup code/i }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /use a 6-digit code instead/i }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("abandons the pending ticket when switching accounts", async () => {
    renderMfa();
    fireEvent.click(screen.getByRole("button", { name: /use a different account/i }));
    await act(async () => {});

    expect(abandonMfaChallengeMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith("/login");
    expect(refreshMock).toHaveBeenCalled();
  });

  it("names the destination address when email OTP is the only factor", () => {
    renderMfa({ emailEnabled: true, totpEnabled: false, email: "user@example.com" });

    expect(screen.getByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(screen.getByText("user@example.com")).toBeInTheDocument();
  });

  it("falls back to generic copy when the email address is unavailable", () => {
    renderMfa({ emailEnabled: true, totpEnabled: false, email: null });

    expect(screen.getByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(screen.getByText("Enter the 6-digit code we sent to your email.")).toBeInTheDocument();
  });
});
