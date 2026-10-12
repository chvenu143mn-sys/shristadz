import { render, screen, fireEvent, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MfaClient } from "./MfaClient";

const { toastMock } = vi.hoisted(() => ({ toastMock: vi.fn() }));

vi.mock("@/components/ui/Toast", () => ({
  useToast: () => ({ toast: toastMock }),
}));

const fetchMock = vi.fn();

type Reply = { ok: boolean; body: unknown };

/** Queue one reply per call; the queue is consumed in order. */
function reply(r: Reply) {
  fetchMock.mockResolvedValueOnce({
    ok: r.ok,
    json: async () => r.body,
  });
}

function call(index = 0) {
  return {
    url: fetchMock.mock.calls[index][0] as string,
    init: (fetchMock.mock.calls[index][1] ?? {}) as RequestInit,
  };
}

async function settle() {
  await act(async () => {});
}

beforeEach(() => {
  fetchMock.mockReset();
  toastMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  reply({ ok: true, body: { enabled: false, hasSecret: false } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function renderMfa() {
  render(<MfaClient />);
  await settle();
}

describe("MfaClient state read", () => {
  it("reads /api/auth/mfa with a GET and no body on mount", async () => {
    await renderMfa();
    expect(call(0).url).toBe("/api/auth/mfa");
    expect(call(0).init.body).toBeUndefined();
  });

  it("shows the not-set-up state from the read", async () => {
    await renderMfa();
    expect(screen.getByRole("button", { name: "Set up MFA" })).toBeInTheDocument();
  });

  it("stays silent when the read fails, without an alert", async () => {
    fetchMock.mockReset();
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    render(<MfaClient />);
    await settle();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set up MFA" })).toBeInTheDocument();
  });

  it("renders the enabled surface when the read says MFA is on", async () => {
    fetchMock.mockReset();
    reply({ ok: true, body: { enabled: true, hasSecret: true } });
    await renderMfa();
    expect(screen.getByRole("button", { name: "Disable MFA" })).toBeInTheDocument();
  });
});

describe("MfaClient setup transition", () => {
  it("POSTs to start setup and shows the returned secret", async () => {
    await renderMfa();
    reply({ ok: true, body: { enabled: false, secret: "JBSWY3DPEHPK3PXP", otpauthUrl: "otpauth://x" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Set up MFA" }));
    });

    expect(call(1).url).toBe("/api/auth/mfa");
    expect(call(1).init.method).toBe("POST");
    expect(call(1).init.body).toBeUndefined();
    expect(screen.getByText("JBSWY3DPEHPK3PXP")).toBeInTheDocument();
  });

  it("shows the setup fallback when start-setup is rejected with no message", async () => {
    await renderMfa();
    reply({ ok: false, body: {} });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Set up MFA" }));
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Could not start MFA setup");
  });

  it("shows the setup message when start-setup is rejected with one", async () => {
    await renderMfa();
    reply({ ok: false, body: { error: "Too many devices are enrolled" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Set up MFA" }));
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Too many devices are enrolled");
  });

  it("reports a dropped connection rather than a setup failure", async () => {
    await renderMfa();
    fetchMock.mockRejectedValueOnce(new Error("offline"));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Set up MFA" }));
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Connection error. Try again.");
  });
});

describe("MfaClient verify transition", () => {
  async function renderConfirming() {
    await renderMfa();
    reply({ ok: true, body: { enabled: false, secret: "ABCDEFGHIJKLMNOP" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Set up MFA" }));
    });
    fireEvent.change(screen.getByLabelText("Confirm 6-digit code"), { target: { value: "123456" } });
  }

  it("PATCHes the verify action and the entered code", async () => {
    await renderConfirming();
    reply({ ok: true, body: { success: true } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enable MFA" }));
    });

    const { url, init } = call(2);
    expect(url).toBe("/api/auth/mfa");
    expect(init.method).toBe("PATCH");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(init.body).toBe('{"action":"verify","code":"123456"}');
    expect(toastMock).toHaveBeenCalledWith("Two-factor authentication is now on");
  });

  it("surfaces the rejection when the route answers 200 with success:false", async () => {
    await renderConfirming();
    reply({ ok: true, body: { success: false, error: "That code isn't valid" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enable MFA" }));
    });

    expect(screen.getAllByRole("alert")[0]).toHaveTextContent("That code isn't valid");
    expect(toastMock).not.toHaveBeenCalledWith("Two-factor authentication is now on");
  });

  it("uses the verify fallback when the rejection carries no message", async () => {
    await renderConfirming();
    reply({ ok: true, body: { success: false } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enable MFA" }));
    });

    expect(screen.getAllByRole("alert")[0]).toHaveTextContent("Verification failed");
  });

  it("keeps the typed code when the request never lands", async () => {
    await renderConfirming();
    fetchMock.mockRejectedValueOnce(new Error("offline"));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enable MFA" }));
    });

    expect(screen.getByLabelText("Confirm 6-digit code")).toHaveValue("123456");
    expect(screen.getAllByRole("alert")[0]).toHaveTextContent("Connection error. Try again.");
  });
});

describe("MfaClient disable + recovery transitions", () => {
  async function renderEnabled() {
    fetchMock.mockReset();
    reply({ ok: true, body: { enabled: true, hasSecret: true } });
    await renderMfa();
    fireEvent.change(screen.getByLabelText("6-digit code"), { target: { value: "654321" } });
  }

  it("PATCHes the disable action and clears the code", async () => {
    await renderEnabled();
    reply({ ok: true, body: {} });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Disable MFA" }));
    });

    expect(call(1).init.body).toBe('{"action":"disable","code":"654321"}');
    expect(toastMock).toHaveBeenCalledWith("Two-factor authentication is now off");
  });

  it("surfaces the disable message and leaves the code in place", async () => {
    await renderEnabled();
    reply({ ok: false, body: { error: "Use your recovery code instead" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Disable MFA" }));
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Use your recovery code instead");
    expect(screen.getByLabelText("6-digit code")).toHaveValue("654321");
  });

  it("PATCHes the recovery-codes action and renders the codes", async () => {
    await renderEnabled();
    reply({ ok: true, body: { codes: ["aaaa-bbbb", "cccc-dddd"] } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Generate recovery codes" }));
    });

    expect(call(1).init.body).toBe('{"action":"recovery-codes","code":"654321"}');
    expect(screen.getByText("aaaa-bbbb")).toBeInTheDocument();
    expect(toastMock).toHaveBeenCalledWith("Recovery codes generated — save them now");
  });

  it("reports a codes failure instead of rendering an empty grid", async () => {
    await renderEnabled();
    reply({ ok: true, body: {} });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Generate recovery codes" }));
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Could not generate recovery codes");
    expect(screen.queryByRole("button", { name: "Copy all" })).not.toBeInTheDocument();
  });
});

describe("MfaClient email-code transitions", () => {
  it("PATCHes email-enable-start and asks for the emailed code", async () => {
    await renderMfa();
    reply({ ok: true, body: {} });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Turn on email codes" }));
    });

    expect(call(1).init.body).toBe('{"action":"email-enable-start"}');
    expect(screen.getByLabelText("Enter the 6-digit code")).toBeInTheDocument();
    expect(toastMock).toHaveBeenCalledWith("Code sent — check your inbox");
  });

  it("PATCHes email-enable with the emailed code and reports the new state", async () => {
    await renderMfa();
    reply({ ok: true, body: {} });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Turn on email codes" }));
    });

    fireEvent.change(screen.getByLabelText("Enter the 6-digit code"), { target: { value: "918273" } });
    reply({ ok: true, body: { emailOtpEnabled: true } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Verify and turn on" }));
    });

    expect(call(2).init.body).toBe('{"action":"email-enable","code":"918273"}');
    expect(toastMock).toHaveBeenCalledWith("Email codes are now on");
  });

  it("shows the email error sink copy, not the TOTP one", async () => {
    await renderMfa();
    reply({ ok: false, body: {} });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Turn on email codes" }));
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  });

  it("reports a dropped connection in the email error sink", async () => {
    await renderMfa();
    fetchMock.mockRejectedValueOnce(new Error("offline"));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Turn on email codes" }));
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Connection error. Try again.");
  });
});