import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import RateLimitsPage from "./page";

/**
 * Console UI guard for the rate-limit policies page.
 *
 * The completion report originally recorded the console interactions as a
 * *manual browser pass*. That is unrepeatable: reaching the panel needs an admin
 * password plus MFA, neither of which exists in the repo, so the check could
 * only ever be re-run by hand. This file turns the same eight checks into
 * automated assertions against the real page component with `fetch` mocked, so
 * they run in `npm test` and in CI forever.
 *
 * What it does NOT cover: the server routes behind the calls (proven live by
 * `scripts/verify-rl-e2e.mjs`) and the admin app's visual layout (no automated
 * screenshot coverage exists for `apps/admin`; `test:visual` targets the main
 * app only).
 *
 * Query note: the filter dropdowns contain options whose text ("GET", "read",
 * "main") collides with table cell text, so assertions about ROWS are scoped to
 * the table. Editor fields are scoped to the dialog, because the toolbar's
 * "Method filter" aria-label also matches a bare /Method/ query. Fields are
 * reached by accessible name (the `Field` wrapper is a `<label>`), not by
 * display value, which is ambiguous because the limit and window inputs can
 * legitimately hold the same number.
 */

type Row = {
  app: string;
  routeKey: string;
  pattern: string;
  method: string;
  methods: string[];
  category: string;
  limitCount: number;
  windowSeconds: number;
  scope: string;
  enabled: boolean;
  hasOverride: boolean;
  overrideMethod: string | null;
  defaultLimit: number;
  defaultWindowSeconds: number;
  defaultScope: string;
  orphaned: boolean;
  notes: string | null;
};

function row(over: Partial<Row> = {}): Row {
  return {
    app: "main",
    routeKey: "health",
    pattern: "/api/health",
    method: "GET",
    methods: ["GET"],
    category: "health",
    limitCount: 60,
    windowSeconds: 60,
    scope: "ip",
    enabled: false,
    hasOverride: false,
    overrideMethod: null,
    defaultLimit: 60,
    defaultWindowSeconds: 60,
    defaultScope: "ip",
    orphaned: false,
    notes: null,
    ...over,
  };
}

const summary = {
  total: 217,
  overridden: 0,
  usingDefault: 217,
  orphaned: 0,
  main: 118,
  admin: 99,
};

const registry = {
  main: { routes: 98, methods: 118, keys: 98 },
  admin: { routes: 62, methods: 99, keys: 62 },
};

describe("RateLimitsPage console", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let respond: (url: string, init?: RequestInit) => { ok: boolean; json: () => Promise<unknown> };

  beforeEach(() => {
    respond = () => ({ ok: true, json: async () => ({ policies: [], summary, registry }) });
    fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      respond(String(input), init)
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", vi.fn(() => true));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** The policies <table>, which is where row assertions belong. */
  function table(): HTMLElement {
    const el = document.querySelector("table");
    if (!el) throw new Error("policies table not rendered");
    return el as HTMLElement;
  }

  /** The open editor panel (Radix Dialog content). */
  function editor(): HTMLElement {
    return screen.getByRole("dialog") as HTMLElement;
  }

  /**
   * The "Registry coverage" line. It is NOT inside the table, and its numbers
   * are split across <span>s, so `getByText("98")` cannot find them. Match the
   * block by its unique leading text, then read the whole line.
   */
  function coverage(): HTMLElement {
    const el = Array.from(document.querySelectorAll("div")).find((d) =>
      (d.textContent ?? "").trim().startsWith("Registry coverage:")
    );
    if (!el) throw new Error("registry coverage block not rendered");
    return el as HTMLElement;
  }

  /**
   * The "Effective policy preview" policy line, e.g.
   * "60 req / 60s · scope ip · DB override". Its text is split across several
   * text nodes, so it is read from the container's textContent rather than
   * matched with getByText.
   */
  function previewLine(): string {
    const re = /^\d+ req \/ \d+s · scope [a-z]+ · (DB override|hardcoded default)$/;
    const el = Array.from(document.querySelectorAll("div")).find((d) =>
      re.test((d.textContent ?? "").trim())
    );
    if (!el) throw new Error("effective-policy preview line not rendered");
    return (el.textContent ?? "").trim();
  }

  /** Wait for the initial GET, then assert on the rendered table. */
  async function renderWith(rows: Row[]) {
    respond = (url, init) => {
      if (url.includes("/api/admin-rate-limits") && (!init || init.method === undefined)) {
        return { ok: true, json: async () => ({ policies: rows, summary, registry }) };
      }
      return { ok: true, json: async () => ({ ok: true }) };
    };
    render(<RateLimitsPage />);
    if (rows.length > 0) await waitFor(() => expect(table()).toBeTruthy());
    else await screen.findByText("No rate limit policies found");
  }

  /** Open the editor for the (single) row under test. */
  async function openEditor() {
    fireEvent.click(screen.getByTitle("Edit policy"));
    await screen.findByText(/Effective policy preview/);
  }

  it("renders registry coverage for both apps", async () => {
    await renderWith([row()]);
    const text = coverage().textContent ?? "";
    expect(text).toContain("98");
    expect(text).toContain("118");
    expect(text).toContain("62");
    expect(text).toContain("99");
    expect(text).toContain("main-app");
    expect(text).toContain("admin");
  });

  it("check 2: shows each row's app, and the app filter is sent to the API", async () => {
    await renderWith([
      row({ app: "main", routeKey: "health" }),
      row({
        app: "admin",
        routeKey: "users",
        pattern: "/api/users",
        method: "GET",
        methods: ["GET", "PATCH", "POST"],
      }),
    ]);

    const cells = within(table());
    expect(cells.getByText("main")).toBeTruthy();
    expect(cells.getByText("admin")).toBeTruthy();

    fetchMock.mockClear();
    fireEvent.change(screen.getByLabelText("Application filter"), { target: { value: "main" } });

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(urls.some((u) => u.includes("app=main"))).toBe(true);
    });
  });

  it("check 3: the method filter narrows to a single method via the API", async () => {
    await renderWith([row({ routeKey: "users", pattern: "/api/users", method: "GET" })]);

    fetchMock.mockClear();
    fireEvent.change(screen.getByLabelText("Method filter"), { target: { value: "DELETE" } });

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(urls.some((u) => u.includes("method=DELETE"))).toBe(true);
    });
  });

  it("check 3b: a multi-method route renders methods as distinct rows", async () => {
    await renderWith([
      row({ routeKey: "users", pattern: "/api/users", method: "GET", methods: ["GET", "PATCH", "POST"] }),
      row({ routeKey: "users", pattern: "/api/users", method: "POST", methods: ["GET", "PATCH", "POST"] }),
      row({ routeKey: "users", pattern: "/api/users", method: "PATCH", methods: ["GET", "PATCH", "POST"] }),
    ]);

    // Three rows share a routeKey, so the method column must disambiguate them.
    const rows = within(table()).getAllByRole("row").slice(1); // drop the header row
    expect(rows).toHaveLength(3);
    const methods = rows.map((r) => within(r).getAllByRole("cell")[3]!.textContent?.trim());
    expect(methods.sort()).toEqual(["GET", "PATCH", "POST"]);
  });

  it("check 4: a row with no override opens with the override ON and previews it", async () => {
    await renderWith([row()]);
    await openEditor();

    // PolicyEditor seeds `enabled` to TRUE for a row that has no override yet
    // (editing.hasOverride ? editing.enabled : true), so opening the editor is
    // itself the "start an override" gesture and the preview shows the values
    // that WOULD be enforced.
    expect(screen.getByText(/Effective policy preview/)).toBeTruthy();
    expect(previewLine()).toBe("60 req / 60s · scope ip · DB override");
    expect(
      screen.getByText(/Hardcoded default: 60 req \/ 60s · scope ip/)
    ).toBeTruthy();
  });

  it("check 4b: switching the override OFF falls back to the hardcoded default", async () => {
    await renderWith([row()]);
    await openEditor();

    fireEvent.click(screen.getByLabelText(/Enable custom override/));

    expect(previewLine()).toBe("60 req / 60s · scope ip · hardcoded default");
  });

  it("check 4c: the preview reflects an edited limit immediately", async () => {
    await renderWith([row()]);
    await openEditor();

    fireEvent.change(within(editor()).getByLabelText(/Request limit/), {
      target: { value: "7" },
    });

    expect(previewLine()).toBe("7 req / 60s · scope ip · DB override");
  });

  it("check 5: saving POSTs every edited field to /api/admin-rate-limits", async () => {
    await renderWith([row()]);
    await openEditor();

    const form = within(editor());
    fireEvent.change(form.getByLabelText(/Request limit/), { target: { value: "7" } });
    fireEvent.change(form.getByLabelText(/Window \(seconds\)/), { target: { value: "120" } });
    fireEvent.change(form.getByLabelText(/^Scope/), { target: { value: "global" } });
    fireEvent.change(form.getByLabelText(/^Category/), { target: { value: "write" } });
    fireEvent.change(screen.getByPlaceholderText("Why this limit was chosen..."), {
      target: { value: "tightened after audit" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      const save = fetchMock.mock.calls.find(
        (c) =>
          String(c[0]) === "/api/admin-rate-limits" &&
          (c[1] as RequestInit | undefined)?.method === "POST"
      );
      expect(save, "no POST /api/admin-rate-limits was issued").toBeTruthy();
      const body = JSON.parse(String((save![1] as RequestInit).body));
      expect(body).toMatchObject({
        app: "main",
        routeKey: "health",
        method: "GET",
        enabled: true,
        limitCount: 7,
        windowSeconds: 120,
        scope: "global",
        category: "write",
        notes: "tightened after audit",
      });
    });
  });

  it("check 5b: moving the method deletes the previous method's override", async () => {
    // An existing override on GET, moved to POST: one logical edit, so the stale
    // GET row must be removed or the route would hold two overrides.
    await renderWith([
      row({ hasOverride: true, enabled: true, overrideMethod: "GET", method: "GET" }),
    ]);
    await openEditor();

    // Scoped to the editor: the toolbar's method filter is also labelled
    // "Method filter", so an unscoped /Method/ query matches two elements.
    fireEvent.change(within(editor()).getByLabelText(/^Method/), { target: { value: "POST" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      const del = fetchMock.mock.calls.find(
        (c) =>
          String(c[0]).includes("/api/admin-rate-limits?") &&
          (c[1] as RequestInit | undefined)?.method === "DELETE"
      );
      expect(del, "the old method override was not deleted").toBeTruthy();
      expect(String(del![0])).toContain("method=GET");
    });
  });

  it("check 5c: saving on the SAME method issues no DELETE", async () => {
    await renderWith([row({ hasOverride: true, enabled: true, overrideMethod: "GET" })]);
    await openEditor();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some((c) => (c[1] as RequestInit | undefined)?.method === "POST")
      ).toBe(true);
    });
    expect(
      fetchMock.mock.calls.some((c) => (c[1] as RequestInit | undefined)?.method === "DELETE")
    ).toBe(false);
  });

  it("check 6: reset asks for confirmation in a dialog, then DELETEs the override", async () => {
    await renderWith([row({ hasOverride: true, enabled: true, overrideMethod: "GET", limitCount: 7 })]);

    // The row reports an override, which is what makes the reset control appear.
    expect(within(table()).getByText("DB Override")).toBeTruthy();

    fetchMock.mockClear();
    fireEvent.click(screen.getByTitle("Reset to hardcoded default"));

    // Nothing is deleted until the confirmation dialog's button is clicked.
    expect(screen.getByRole("button", { name: "Reset to default" })).toBeTruthy();
    expect(
      fetchMock.mock.calls.some((c) => (c[1] as RequestInit | undefined)?.method === "DELETE")
    ).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Reset to default" }));

    await waitFor(() => {
      const del = fetchMock.mock.calls.find(
        (c) => (c[1] as RequestInit | undefined)?.method === "DELETE"
      );
      expect(del, "no DELETE was issued on reset").toBeTruthy();
      expect(String(del![0])).toContain("routeKey=health");
    });
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it("check 6b: reset is a no-op when the dialog is dismissed", async () => {
    await renderWith([row({ hasOverride: true, enabled: true, overrideMethod: "GET" })]);

    fetchMock.mockClear();
    fireEvent.click(screen.getByTitle("Reset to hardcoded default"));
    fireEvent.click(screen.getByRole("button", { name: "Keep override" }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Reset to default" })).toBeNull()
    );
    expect(
      fetchMock.mock.calls.some((c) => (c[1] as RequestInit | undefined)?.method === "DELETE")
    ).toBe(false);
  });

  it("check 7: a non-overridden row reports Default and offers no reset control", async () => {
    await renderWith([row()]);
    expect(within(table()).getByText("Default")).toBeTruthy();
    expect(screen.queryByTitle("Reset to hardcoded default")).toBeNull();
    expect(within(table()).getByText("hardcoded default")).toBeTruthy();
  });

  it("check 8: an orphaned row is labelled and the orphaned filter is sent upstream", async () => {
    await renderWith([
      row({
        routeKey: "promotions-id",
        pattern: "/api/promotions/[id]",
        orphaned: true,
        hasOverride: true,
      }),
    ]);

    expect(within(table()).getByText("Orphaned")).toBeTruthy();
    expect(within(table()).getByText(/orphaned DB row/)).toBeTruthy();

    fetchMock.mockClear();
    fireEvent.change(screen.getByLabelText("Source filter"), { target: { value: "orphaned" } });
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(urls.some((u) => u.includes("status=orphaned"))).toBe(true);
    });
  });

  it("surfaces a load failure instead of rendering an empty table", async () => {
    respond = () => ({ ok: false, json: async () => ({}) });
    render(<RateLimitsPage />);
    await screen.findByText(/Failed to load policies/);
  });

  it("search filters client-side without another request", async () => {
    await renderWith([
      row({ routeKey: "health", pattern: "/api/health" }),
      row({ routeKey: "feed", pattern: "/api/feed" }),
    ]);

    fetchMock.mockClear();
    fireEvent.change(screen.getByPlaceholderText("Search routes..."), { target: { value: "feed" } });

    await waitFor(() => expect(within(table()).queryByText("health")).toBeNull());
    expect(within(table()).getByText("feed")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
