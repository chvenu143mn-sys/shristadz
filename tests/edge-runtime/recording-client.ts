/**
 * Recording Supabase client for the sender harness.
 *
 * The Edge Function creates one client per request and speaks to Postgres
 * through the PostgREST builder (`from().select().eq()...`, `.insert()`,
 * `.update()`) plus `.rpc()`. This module reproduces just that surface, records
 * every statement, and lets a test script each response.
 *
 * Deliberately NOT a mock of Supabase at large: it implements only the calls
 * `send-push/index.ts` actually makes, so any NEW call the sender starts making
 * fails loudly (an unknown table returns an empty result and is recorded) rather
 * than silently passing.
 */

export interface Statement {
  op: "select" | "insert" | "update" | "rpc";
  table: string;
  filters: Record<string, unknown>;
  payload?: unknown;
  args?: Record<string, unknown>;
}

export interface Answer {
  data?: unknown;
  error?: unknown;
}

/**
 * Scripted replies, keyed by `<op>:<name>`.
 *
 * A key may map to an ARRAY of answers, consumed in call order. This matters
 * because the sender reads `app_setting` twice in one request for different
 * purposes - first `push_dispatch_secret` (via `.maybeSingle()`), then the
 * VAPID/fcm keys (as a list) - and a single canned reply cannot describe both.
 */
export type Script = Record<string, Answer | Answer[]>;

export interface Harness {
  statements: Statement[];
  /** Statements to one table, in order. */
  forTable(table: string): Statement[];
  /** RPC calls to one function, in order. */
  forRpc(fn: string): Statement[];
  /** The single UPDATE to a table - throws unless exactly one happened. */
  updateTo(table: string): Statement;
}

const empty: Answer = { data: null, error: null };

/** Resolves a script entry, honoring ordered answers for repeated calls. */
function takeAnswer(script: Script, key: string, seen: Record<string, number>): Answer {
  const entry = script[key];
  if (entry === undefined) return empty;
  if (Array.isArray(entry)) {
    const index = seen[key] ?? 0;
    seen[key] = index + 1;
    return entry[Math.min(index, entry.length - 1)] ?? empty;
  }
  return entry;
}

/**
 * PostgREST lets a caller `await` the builder directly OR terminate it with
 * `.single()`/`.maybeSingle()`. The sender does both (`get_user_notification_
 * preferences` is terminated with `.single()`; every table write is awaited
 * bare), so this implements the union of those shapes.
 */
class RpcBuilder implements PromiseLike<Answer> {
  constructor(
    private readonly fn: string,
    private readonly args: Record<string, unknown>,
    private readonly record: (s: Statement) => void,
    private readonly script: Script,
    private readonly seen: Record<string, number>
  ) {}

  private settle(): Answer {
    this.record({ op: "rpc", table: this.fn, filters: {}, args: this.args });
    return takeAnswer(this.script, `rpc:${this.fn}`, this.seen);
  }

  async single(): Promise<Answer> {
    return this.settle();
  }

  async maybeSingle(): Promise<Answer> {
    return this.settle();
  }

  then<R1 = Answer, R2 = never>(
    onfulfilled?: ((value: Answer) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null
  ): PromiseLike<R1 | R2> {
    return Promise.resolve(this.settle()).then(onfulfilled, onrejected);
  }
}

class Builder implements PromiseLike<Answer> {
  private op: Statement["op"] = "select";
  private readonly statement: Statement;

  constructor(
    private readonly table: string,
    private readonly record: (s: Statement) => void,
    private readonly script: Script,
    private readonly seen: Record<string, number>
  ) {
    this.statement = { op: "select", table, filters: {} };
  }

  select(_columns?: string): this {
    return this;
  }

  insert(payload: unknown): this {
    this.op = "insert";
    this.statement.payload = payload;
    return this;
  }

  update(payload: unknown): this {
    this.op = "update";
    this.statement.payload = payload;
    return this;
  }

  eq(column: string, value: unknown): this {
    this.statement.filters[column] = value;
    return this;
  }

  in(column: string, values: unknown): this {
    this.statement.filters[column] = values;
    return this;
  }

  limit(): this {
    return this;
  }

  private settle(): Answer {
    this.statement.op = this.op;
    this.record(this.statement);
    return takeAnswer(this.script, `${this.op}:${this.table}`, this.seen);
  }

  async maybeSingle(): Promise<Answer> {
    return this.settle();
  }

  async single(): Promise<Answer> {
    return this.settle();
  }

  then<R1 = Answer, R2 = never>(
    onfulfilled?: ((value: Answer) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null
  ): PromiseLike<R1 | R2> {
    // `await`ing the builder itself (`.update(...).eq(...)`) must also settle.
    return Promise.resolve(this.settle()).then(onfulfilled, onrejected);
  }
}

export function makeRecorder(script: Script): {
  statements: Statement[];
  client: {
    from(table: string): Builder;
    rpc(fn: string, args: Record<string, unknown>): RpcBuilder;
  };
  harness: Harness;
} {
  const statements: Statement[] = [];
  const seen: Record<string, number> = {};

  const client = {
    from(table: string): Builder {
      return new Builder(
        table,
        (s) => statements.push({ ...s, filters: { ...s.filters } }),
        script,
        seen
      );
    },
    rpc(fn: string, args: Record<string, unknown>): RpcBuilder {
      return new RpcBuilder(fn, args, (s) => statements.push(s), script, seen);
    },
  };

  const harness: Harness = {
    statements,
    forTable: (table) => statements.filter((s) => s.op !== "rpc" && s.table === table),
    forRpc: (fn) => statements.filter((s) => s.op === "rpc" && s.table === fn),
    updateTo: (table) => {
      const updates = statements.filter((s) => s.op === "update" && s.table === table);
      if (updates.length !== 1) {
        throw new Error(`expected exactly 1 update to ${table}, saw ${updates.length}`);
      }
      return updates[0];
    },
  };

  return { statements, client, harness };
}
