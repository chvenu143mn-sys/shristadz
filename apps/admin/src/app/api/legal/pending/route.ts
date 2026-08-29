import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? searchParams.get("search") ?? "").trim().toLowerCase();
    const behaviorFilter = (searchParams.get("behavior") ?? searchParams.get("block") ?? "all").toLowerCase();
    const pageParam = parseInt(searchParams.get("page") ?? "1", 10);
    const limitParam = parseInt(searchParams.get("limit") ?? "50", 10);
    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 50;

    const { data: requirements, count: totalPendingCount, error } = await admin
      .from("legal_reacceptance_requirements")
      .select("id, user_id, required_version_id, status, created_at, completed_at", { count: "exact" })
      .eq("status", "PENDING")
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) {
      const msg = String((error as any).message ?? "");
      const code = (error as any).code;
      if (code === "42P01" || msg.includes("does not exist")) {
        return NextResponse.json({
          pending: [],
          total: 0,
          page,
          limit,
          totalPages: 0,
          stats: { total: 0, block: 0, prompt: 0 },
        });
      }
      throw error;
    }

    const rowsRaw = (requirements as any[]) ?? [];
    if (rowsRaw.length === 0) {
      return NextResponse.json({
        pending: [],
        total: 0,
        page,
        limit,
        totalPages: 0,
        stats: { total: 0, block: 0, prompt: 0 },
      });
    }

    const versionIds = [...new Set(rowsRaw.map((r) => r.required_version_id).filter(Boolean))];
    const userIds = [...new Set(rowsRaw.map((r) => r.user_id).filter(Boolean))];

    const [versionsRes, usersRes] = await Promise.all([
      versionIds.length > 0
        ? admin.from("legal_document_versions").select("id, document_id, version, major_version, minor_version, change_severity, status, effective_at, published_at").in("id", versionIds)
        : Promise.resolve({ data: [], error: null } as any),
      userIds.length > 0
        ? admin.from("User").select("id, name, username, email, image").in("id", userIds.slice(0, 200))
        : Promise.resolve({ data: [], error: null } as any),
    ]);

    if (versionsRes.error) throw versionsRes.error;
    if (usersRes.error) throw usersRes.error;

    const versionMap: Record<string, any> = {};
    for (const v of (versionsRes.data as any[]) ?? []) versionMap[v.id] = v;

    const docIds = [...new Set((versionsRes.data as any[] ?? []).map((v) => v.document_id).filter(Boolean))];
    let docMap: Record<string, any> = {};
    if (docIds.length > 0) {
      const { data: docs, error: docErr } = await admin
        .from("legal_documents")
        .select("id, slug, title, document_type, audience, default_reacceptance_behavior, is_required, is_active")
        .in("id", docIds);
      if (docErr) throw docErr;
      for (const d of (docs as any[]) ?? []) docMap[d.id] = d;
    }

    const userMap: Record<string, any> = {};
    for (const u of (usersRes.data as any[]) ?? []) userMap[u.id] = u;

    const acceptCheckIds = rowsRaw.slice(0, 100).map((r) => ({ user_id: r.user_id, document_id: versionMap[r.required_version_id]?.document_id })).filter((x) => x.document_id);

    let enriched = rowsRaw.map((r) => {
      const version = versionMap[r.required_version_id] ?? null;
      const doc = version ? docMap[version.document_id] ?? null : null;
      const user = userMap[r.user_id] ?? null;
      const behavior = (doc?.default_reacceptance_behavior ?? "PROMPT") as "BLOCK" | "PROMPT";
      const createdAt = r.created_at ? new Date(r.created_at) : null;
      const daysPending = createdAt ? Math.floor((Date.now() - createdAt.getTime()) / (24 * 60 * 60 * 1000)) : 0;
      return {
        id: String(r.id),
        userId: r.user_id,
        user_id: r.user_id,
        user,
        userLabel: user ? user.name ?? user.username ?? user.email ?? "Unknown" : r.user_id.slice(0, 8),
        handle: user ? `@${user.username}` : "—",
        email: user?.email ?? null,
        requiredVersionId: r.required_version_id,
        versionId: r.required_version_id,
        version: version?.version ?? "—",
        majorVersion: version?.major_version ?? null,
        minorVersion: version?.minor_version ?? null,
        changeSeverity: version?.change_severity ?? null,
        documentId: version?.document_id ?? null,
        documentSlug: doc?.slug ?? "—",
        documentTitle: doc?.title ?? "—",
        documentType: doc?.document_type ?? "—",
        audience: doc?.audience ?? "—",
        behavior,
        isBlock: behavior === "BLOCK",
        isPrompt: behavior === "PROMPT",
        status: String(r.status).toLowerCase(),
        rawStatus: r.status,
        createdAt: r.created_at,
        created_at: r.created_at,
        createdAtLabel: r.created_at
          ? new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
          : "",
        completedAt: r.completed_at,
        daysPending,
        daysPendingLabel: daysPending === 0 ? "today" : `${daysPending}d ago`,
      };
    });

    const blockCount = enriched.filter((r) => r.behavior === "BLOCK").length;
    const promptCount = enriched.filter((r) => r.behavior === "PROMPT").length;
    const stats = {
      total: totalPendingCount ?? enriched.length,
      totalSampled: enriched.length,
      block: blockCount,
      prompt: promptCount,
    };

    if (behaviorFilter !== "all") {
      const want = behaviorFilter.toUpperCase();
      if (want === "BLOCK" || want === "PROMPT") {
        enriched = enriched.filter((r) => r.behavior === want);
      } else if (want === "true" || want === "1") {
        enriched = enriched.filter((r) => r.behavior === "BLOCK");
      } else if (want === "false" || want === "0") {
        enriched = enriched.filter((r) => r.behavior === "PROMPT");
      }
    }

    if (q) {
      enriched = enriched.filter(
        (r) =>
          r.userLabel.toLowerCase().includes(q) ||
          (r.handle && r.handle.toLowerCase().includes(q)) ||
          (r.email && r.email.toLowerCase().includes(q)) ||
          r.documentSlug.toLowerCase().includes(q) ||
          r.documentTitle.toLowerCase().includes(q) ||
          r.version.toLowerCase().includes(q)
      );
    }

    const filteredTotal = enriched.length;
    const totalPages = Math.ceil(filteredTotal / limit);
    const offset = (page - 1) * limit;
    const paged = enriched.slice(offset, offset + limit);

    return NextResponse.json({
      pending: paged,
      total: filteredTotal,
      page,
      limit,
      totalPages,
      stats,
    });
  } catch (error) {
    console.error("Admin legal pending API error:", error);
    return NextResponse.json({ error: "Failed to fetch pending re-acceptances" }, { status: 500 });
  }
}
