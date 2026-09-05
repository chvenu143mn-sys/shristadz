import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

type QuestionRow = {
  id: string;
  productId: string;
  userId: string;
  question: string;
  answer: string | null;
  createdAt: string;
  username?: string | null;
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limit = await rateLimit({
    key: `qa:get:${ipKey(request)}`,
    limit: 120,
    windowMs: 60_000,
  });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const { id: productId } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("product_questions")
    .select("id, productId, userId, question, answer, createdAt, username")
    .eq("productId", productId)
    .order("createdAt", { ascending: false })
    .limit(50);

  if (error) {
    const msg = String(error.message ?? "");
    if (msg.includes("does not exist") || msg.includes("relation") || (error as unknown as { code?: string }).code === "42P01") {
      return NextResponse.json({ questions: [] });
    }
    console.error("QA GET error:", error);
    return NextResponse.json({ error: "Failed to load questions" }, { status: 500 });
  }

  const questions: QuestionRow[] = (data as QuestionRow[]) ?? [];
  return NextResponse.json({ questions });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limit = await rateLimit({
    key: `qa:post:${ipKey(request)}`,
    limit: 10,
    windowMs: 60_000,
  });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const { id: productId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { question?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const question = String(body.question ?? "").trim().slice(0, 500);
  if (!question || question.length < 5) {
    return NextResponse.json({ error: "Question too short" }, { status: 400 });
  }

  const payload = {
    productId,
    userId: user.id,
    question,
    answer: null,
  };

  const { data, error } = await supabase
    .from("product_questions")
    .insert(payload)
    .select("id, productId, userId, question, answer, createdAt")
    .single();

  if (error) {
    const msg = String(error.message ?? "");
    if (msg.includes("does not exist") || msg.includes("relation") || (error as unknown as { code?: string }).code === "42P01") {
      const fallback: QuestionRow = {
        id: `tmp-${Date.now()}`,
        productId,
        userId: user.id,
        question,
        answer: null,
        createdAt: new Date().toISOString(),
      };
      return NextResponse.json({ question: fallback, persisted: false }, { status: 202 });
    }
    console.error("QA POST error:", error);
    return NextResponse.json({ error: "Failed to create question" }, { status: 500 });
  }

  return NextResponse.json({ question: data }, { status: 201 });
}
