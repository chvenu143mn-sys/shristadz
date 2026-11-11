import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit } from "@/lib/validate";

const EMPTY = (page: number, limit: number) => ({
  pending: [],
  total: 0,
  page,
  limit,
  totalPages: 0,
  stats: { total: 0, block: 0, prompt: 0 },
});

const STATS_SAMPLE = 500;
const SEARCH_ID_CAP = 100;
const BEHAVIOR_ID_CAP = 200;

type VersionRow = {
  id: string;
  document_id: string;
  version: string | null;
  major_version: number;
  minor_version: number;
  change_severity: string;
  status: string;
  effective_at: string | null;
  published_at: string | null;
};

type DocRow = {
  id: string;
  slug: string;
  title: string;
  document_type: string;
  audience: string;
  default_reacceptance_behavior: string;
  is_required: boolean;
  is_active: boolean;
};

async function inChunks<T>(
  ids: string[],
  run: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await run(ids.slice(i, i + 100));
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
  }
  return out;
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? searchParams.get("search") ?? "").trim().toLowerCase();
    const behaviorFilter = (searchParams.get("behavior") ?? searchParams.get("block") ?? "all").toLowerCase();
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);
    const offset = (page - 1) * limit;
    const needsFullSet = behaviorFilter !== "all" || q.length > 0;

    const { data: statRows, count: totalPendingCount, error } = await admin
      .from("legal_reacceptance_requirements")
      .select("required_version_id", { count: "exact" })
      .eq("status", "PENDING")
      .order("created_at", { ascending: false })
      .limit(STATS_SAMPLE);

    if (error) {
      const msg = String((error as any).message ?? "");
      const code = (error as any).code;
      if (code === "42P01" || msg.includes("does not exist")) {
        return NextResponse.json(EMPTY(page, limit));
      }
      throw error;
    }

    const statsRows = (statRows as Array<{ required_version_id: string | null }> | null) ?? [];
    const allVersionIds = [
      ...new Set(statsRows.map((r) => r.required_version_id).filter(Boolean) as string[]),
    ];

    const versionMap: Record<string, VersionRow> = {};
    const docMap: Record<string, DocRow> = {};

    const loadVersionMaps = async (ids: Array<string | null>) => {
      const missing = [
        ...new Set(ids.filter((id): id is string => Boolean(id) && !versionMap[id as string])),
      ];
      if (missing.length === 0) return;
      const fetched = await inChunks<VersionRow>(missing, (chunk) =>
        admin
          .from("legal_document_versions")
          .select(
            "id, document_id, version, major_version, minor_version, change_severity, status, effective_at, published_at"
          )
          .in("id", chunk)
      );
      const newDocIds: string[] = [];
      for (const v of fetched) {
        versionMap[v.id] = v;
        if (v.document_id && !docMap[v.document_id]) newDocIds.push(v.document_id);
      }
      if (newDocIds.length > 0) {
        const docs = await inChunks<DocRow>([...new Set(newDocIds)], (chunk) =>
          admin
            .from("legal_documents")
            .select(
              "id, slug, title, document_type, audience, default_reacceptance_behavior, is_required, is_active"
            )
            .in("id", chunk)
        );
        for (const d of docs) docMap[d.id] = d;
      }
    };

    await loadVersionMaps(allVersionIds);

    const behaviorOfVersion = (versionId: string | null): "BLOCK" | "PROMPT" => {
      const version = versionId ? versionMap[versionId] : null;
      const doc = version ? docMap[version.document_id] ?? null : null;
      return (doc?.default_reacceptance_behavior ?? "PROMPT") as "BLOCK" | "PROMPT";
    };

    let block = 0;
    let prompt = 0;
    for (const r of statsRows) {
      if (behaviorOfVersion(r.required_version_id) === "BLOCK") block++;
      else prompt++;
    }
    const stats = {
      total: totalPendingCount ?? statsRows.length,
      totalSampled: statsRows.length,
      block,
      prompt,
    };

    if (statsRows.length === 0) {
      return NextResponse.json({ ...EMPTY(page, limit), stats });
    }

    const dataQuery = admin
      .from("legal_reacceptance_requirements")
      .select("id, user_id, required_version_id, status, created_at, completed_at", {
        count: "exact",
      })
      .eq("status", "PENDING");

    if (needsFullSet) {
      const want =
        behaviorFilter === "block" || behaviorFilter === "true" || behaviorFilter === "1"
          ? "BLOCK"
          : behaviorFilter === "prompt" || behaviorFilter === "false" || behaviorFilter === "0"
            ? "PROMPT"
            : null;

      if (want) {
        const { data: behaviorRows, error: behaviorErr } = await admin
          .from("legal_document_versions")
          .select("id, legal_documents!inner(default_reacceptance_behavior)")
          .eq("legal_documents.default_reacceptance_behavior", want)
          .limit(BEHAVIOR_ID_CAP);
        if (behaviorErr) throw behaviorErr;
        const behaviorVersionIds = ((behaviorRows ?? []) as Array<{ id: string }>)
          .map((v) => v.id)
          .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
        if (behaviorVersionIds.length === 0) {
          return NextResponse.json({ ...EMPTY(page, limit), stats });
        }
        dataQuery.in("required_version_id", behaviorVersionIds);
      }

      if (q) {
        // Strip PostgREST syntax characters so the pattern can never break the
        // or-clause (same escaper as /api/users). User and document fields live
        // in different tables and cannot share one .or(), so each side resolves
        // to an id set that the page query ORs in SQL.
        const safe = q.replace(/[%_\\]/g, "\\$&").replace(/[,"()]/g, "").slice(0, 100);
        if (safe) {
          const like = `%${safe}%`;
          const [userMatches, versionMatches] = await Promise.all([
            admin
              .from("User")
              .select("id")
              .or(`name.ilike.${like},username.ilike.${like},email.ilike.${like}`)
              .limit(SEARCH_ID_CAP),
            admin
              .from("legal_document_versions")
              .select("id, legal_documents!inner(title, slug)")
              .or(
                `version.ilike.${like},legal_documents.title.ilike.${like},legal_documents.slug.ilike.${like}`
              )
              .limit(SEARCH_ID_CAP),
          ]);
          if (userMatches.error) throw userMatches.error;
          if (versionMatches.error) throw versionMatches.error;
          const matchedUserIds = ((userMatches.data ?? []) as Array<{ id: string }>)
            .map((u) => u.id)
            .filter((id) => /^[A-Za-z0-9_-]+$/.test(id));
          const matchedVersionIds = ((versionMatches.data ?? []) as Array<{ id: string }>)
            .map((v) => v.id)
            .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
          const clauses = [
            matchedUserIds.length > 0 ? `user_id.in.(${matchedUserIds.join(",")})` : null,
            matchedVersionIds.length > 0
              ? `required_version_id.in.(${matchedVersionIds.join(",")})`
              : null,
          ].filter((c): c is string => Boolean(c));
          if (clauses.length === 0) {
            return NextResponse.json({ ...EMPTY(page, limit), stats });
          }
          dataQuery.or(clauses.join(","));
        }
      }
    }

    const { data: requirements, count: filteredCount, error: dataErr } = await dataQuery
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (dataErr) throw dataErr;

    const rowsRaw = (requirements as any[]) ?? [];
    await loadVersionMaps(rowsRaw.map((r) => r.required_version_id));
    const userIds = [...new Set(rowsRaw.map((r) => r.user_id).filter(Boolean))] as string[];

    const users =
      userIds.length > 0
        ? await inChunks<{ id: string; name: string | null; username: string; email: string; image: string | null }>(
            userIds,
            (chunk) =>
              admin.from("User").select("id, name, username, email, image").in("id", chunk)
          )
        : [];

    const userMap: Record<string, any> = {};
    for (const u of users) userMap[u.id] = u;

    const enriched = rowsRaw.map((r) => {
      const version = versionMap[r.required_version_id] ?? null;
      const doc = version ? docMap[version.document_id] ?? null : null;
      const user = userMap[r.user_id] ?? null;
      const behavior = behaviorOfVersion(r.required_version_id);
      const createdAt = r.created_at ? new Date(r.created_at) : null;
      const daysPending = createdAt
        ? Math.floor((Date.now() - createdAt.getTime()) / (24 * 60 * 60 * 1000))
        : 0;
      return {
        id: String(r.id),
        userId: r.user_id,
        user_id: r.user_id,
        user,
        userLabel: user ? user.name ?? user.username ?? user.email ?? "Unknown" : r.user_id.slice(0, 8),
        handle: user ? `@${user.username}` : " - ",
        email: user?.email ?? null,
        requiredVersionId: r.required_version_id,
        versionId: r.required_version_id,
        version: version?.version ?? " - ",
        majorVersion: version?.major_version ?? null,
        minorVersion: version?.minor_version ?? null,
        changeSeverity: version?.change_severity ?? null,
        documentId: version?.document_id ?? null,
        documentSlug: doc?.slug ?? " - ",
        documentTitle: doc?.title ?? " - ",
        documentType: doc?.document_type ?? " - ",
        audience: doc?.audience ?? " - ",
        behavior,
        isBlock: behavior === "BLOCK",
        isPrompt: behavior === "PROMPT",
        status: String(r.status).toLowerCase(),
        rawStatus: r.status,
        createdAt: r.created_at,
        created_at: r.created_at,
        createdAtLabel: r.created_at
          ? new Date(r.created_at).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "",
        completedAt: r.completed_at,
        daysPending,
        daysPendingLabel: daysPending === 0 ? "today" : `${daysPending}d ago`,
      };
    });

    const filteredTotal = needsFullSet ? filteredCount ?? enriched.length : stats.total;

    return NextResponse.json({
      pending: enriched,
      total: filteredTotal,
      page,
      limit,
      totalPages: Math.ceil(filteredTotal / limit),
      stats,
    });
  } catch (error) {
    console.error("Admin legal pending API error:", error);
    return adminError(request, "Failed to fetch pending re-acceptances", 500);
  }
}
