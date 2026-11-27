import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  state: {
    data: null as { value: string | null } | null,
    error: null as unknown,
    throws: false,
    fromTable: "",
    selectedKey: "",
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    if (h.state.throws) throw new Error("service role unavailable");
    const query: Record<string, unknown> = {};
    query.select = () => query;
    query.eq = (column: string, value: string) => {
      h.state.selectedKey = value;
      return query;
    };
    query.maybeSingle = async () => ({ data: h.state.data, error: h.state.error });
    return {
      from: (table: string) => {
        h.state.fromTable = table;
        return query;
      },
    };
  },
}));

import {
  DEFAULT_MAINTENANCE_MESSAGE,
  MAX_MAINTENANCE_MESSAGE_LENGTH,
  getMaintenanceMessage,
} from "./maintenance-message";

describe("getMaintenanceMessage", () => {
  beforeEach(() => {
    h.state.data = null;
    h.state.error = null;
    h.state.throws = false;
    h.state.fromTable = "";
    h.state.selectedKey = "";
  });

  it("reads the maintenance_message key from AppSetting", async () => {
    await getMaintenanceMessage();

    expect(h.state.fromTable).toBe("AppSetting");
    expect(h.state.selectedKey).toBe("maintenance_message");
  });

  it("returns the stored message trimmed", async () => {
    h.state.data = { value: "  Back at 6pm IST.  " };

    await expect(getMaintenanceMessage()).resolves.toBe("Back at 6pm IST.");
  });

  it("collapses internal whitespace into one line", async () => {
    h.state.data = { value: "Back at 6pm.\n\nThanks   for waiting." };

    await expect(getMaintenanceMessage()).resolves.toBe("Back at 6pm. Thanks for waiting.");
  });

  it("caps the message at the admin's 500-character limit", async () => {
    h.state.data = { value: "x".repeat(900) };

    const message = await getMaintenanceMessage();

    expect(message).toHaveLength(MAX_MAINTENANCE_MESSAGE_LENGTH);
  });

  it("falls back when the stored value is empty", async () => {
    h.state.data = { value: "" };

    await expect(getMaintenanceMessage()).resolves.toBe(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("falls back when the stored value is whitespace only", async () => {
    h.state.data = { value: "   \n\t " };

    await expect(getMaintenanceMessage()).resolves.toBe(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("falls back when the row is missing", async () => {
    h.state.data = null;

    await expect(getMaintenanceMessage()).resolves.toBe(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("falls back when the query reports an error", async () => {
    h.state.error = { message: "permission denied for table AppSetting" };

    await expect(getMaintenanceMessage()).resolves.toBe(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("falls back when the client cannot be constructed", async () => {
    h.state.throws = true;

    await expect(getMaintenanceMessage()).resolves.toBe(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("keeps non-Latin text and emoji verbatim", async () => {
    h.state.data = { value: "अभी रखरखाव चल रहा है 🛠️" };

    await expect(getMaintenanceMessage()).resolves.toBe("अभी रखरखाव चल रहा है 🛠️");
  });

  it("exposes the current fallback copy verbatim", () => {
    expect(DEFAULT_MAINTENANCE_MESSAGE).toBe(
      "We are making improvements. Please try again in a little while  -  your videos and saves are safe."
    );
  });
});
