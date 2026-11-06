"use client";

import { useState } from "react";
import { colors as C, radius as R, spacing as S } from "@/design-system";

/**
 * ISOLATED DESIGN PREVIEW (premium SaaS, full-width) for the creator + brand
 * surface. Not linked anywhere, not wired to live data. Status-driven:
 * apply → review → choose plan (Free entry / Silver / Gold) → active.
 */

type Vertical = "creator" | "brand";
type CreatorState = "none" | "pending" | "changes" | "choose" | "active";
type BrandState = "none" | "pending" | "active";
type AnyState = CreatorState | BrandState;

const t = {
  pageTitle: { fontSize: 40, lineHeight: 1.12, fontWeight: 750, letterSpacing: "-0.03em", color: C.ink },
  pageTitleSub: { fontSize: 24, lineHeight: 1.25, fontWeight: 700, letterSpacing: "-0.02em", color: C.ink },
  sectionTitle: { fontSize: 20, lineHeight: 1.3, fontWeight: 700, letterSpacing: "-0.015em", color: C.ink },
  body: { fontSize: 16, lineHeight: 1.65, color: C.ink2 },
  small: { fontSize: 14, lineHeight: 1.55, color: C.ink3 },
  label: { fontSize: 12, letterSpacing: "0.1em", textTransform: "uppercase" as const, color: C.ink4 },
  metric: { fontSize: 34, lineHeight: 1.1, fontWeight: 750, letterSpacing: "-0.02em", color: C.ink },
};

const btnBase = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 52,
  padding: "0 28px",
  borderRadius: R.rmd,
  fontSize: 16,
  fontWeight: 650,
  cursor: "pointer",
  border: "1px solid transparent",
  transition: "background-color 150ms cubic-bezier(0.2,0.8,0.2,1)",
} as const;

const primary = { ...btnBase, background: C.accentCta, color: C.accentInk } as const;
const ghost = { ...btnBase, background: "transparent", color: C.ink, borderColor: C.lineStrong } as const;

function Section({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <section style={{ width: "100%", ...style }}>
      {children}
    </section>
  );
}

function Card({ children, tone = "default", style }: { children: React.ReactNode; tone?: "default" | "highlight"; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        border: `1px solid ${tone === "highlight" ? C.lineStrong : C.line}`,
        borderRadius: R.rlg,
        background: C.surface,
        padding: `${S[6]}px`,
        width: "100%",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function StepPill({ label, active, done }: { label: string; active?: boolean; done?: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 16px",
        borderRadius: R.full,
        border: `1px solid ${active ? C.accent : done ? C.lineStrong : C.line}`,
        color: active ? C.accent : done ? C.ink2 : C.ink4,
        fontSize: 14,
        fontWeight: 600,
        background: active ? C.accentSoft : "transparent",
        whiteSpace: "nowrap",
      }}
    >
      <span aria-hidden style={{ width: 8, height: 8, borderRadius: R.full, background: active ? C.accent : done ? C.success : C.ink4 }} />
      {label}
    </span>
  );
}

function StatusBanner({ title, body, tone }: { title: string; body: string; tone: "pending" | "ok" | "warn" }) {
  const color = tone === "ok" ? C.success : tone === "warn" ? C.save : C.ink4;
  return (
    <Card style={{ display: "flex", gap: 20, alignItems: "flex-start" }}>
      <span aria-hidden style={{ width: 12, height: 12, borderRadius: R.full, background: color, marginTop: 7, flexShrink: 0 }} />
      <div style={{ maxWidth: 720 }}>
        <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: C.ink }}>{title}</p>
        <p style={{ ...t.body, margin: "6px 0 0" }}>{body}</p>
      </div>
    </Card>
  );
}

export default function CreatorBillingPreviewPremium() {
  const [vertical, setVertical] = useState<Vertical>("creator");
  const [creatorState, setCreatorState] = useState<CreatorState>("none");
  const [brandState, setBrandState] = useState<BrandState>("none");
  const [notice, setNotice] = useState<string | null>(null);

  const state = vertical === "creator" ? creatorState : brandState;
  const say = (m: string) => setNotice(`Preview: ${m}`);

  const creatorSteps = [
    { id: "none" as const, label: "Apply" },
    { id: "pending" as const, label: "Review" },
    { id: "choose" as const, label: "Plan" },
    { id: "active" as const, label: "Active" },
  ];
  const brandSteps = [
    { id: "none" as const, label: "Apply" },
    { id: "pending" as const, label: "Review" },
    { id: "active" as const, label: "Active" },
  ];
  const steps = vertical === "creator" ? creatorSteps : brandSteps;
  const stepIndex = steps.findIndex((s) => s.id === state);

  return (
    <main style={{ minHeight: "100vh", background: C.bg, color: C.ink }}>
      {/* Subtle brand gradient wash, full-bleed */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 420,
          background: "radial-gradient(600px 260px at 70% -40px, rgba(232,73,29,0.14), transparent 70%)",
          pointerEvents: "none",
        }}
      />

      {/* App top bar, full width */}
      <header style={{ position: "sticky", top: 0, zIndex: 10, borderBottom: `1px solid ${C.line}`, background: "rgba(0,0,0,0.8)", backdropFilter: "blur(16px)" }}>
        <div style={{ maxWidth: 1440, margin: "0 auto", padding: "16px 40px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-0.02em" }}>Getnayi</span>
            <span style={{ ...t.small, padding: "4px 12px", border: `1px solid ${C.lineStrong}`, borderRadius: R.full }}>
              Design preview
            </span>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {(["creator", "brand"] as Vertical[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => { setVertical(v); setNotice(null); }}
                aria-pressed={vertical === v}
                style={{
                  ...ghost,
                  minHeight: 40,
                  padding: "0 20px",
                  fontSize: 15,
                  background: vertical === v ? C.surface3 : "transparent",
                  borderColor: vertical === v ? C.lineStrong : C.line,
                }}
              >
                {v === "creator" ? "Creator" : "Brand"}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div style={{ maxWidth: 1440, margin: "0 auto", padding: "56px 40px 120px", display: "flex", flexDirection: "column", gap: 56 }}>
        {/* Journey stepper, stretched */}
        <Section>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            {steps.map((s, i) => (
              <span key={s.id} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <button
                  type="button"
                  onClick={() => { setNotice(null); if (vertical === "creator") setCreatorState(s.id as CreatorState); else setBrandState(s.id as BrandState); }}
                  style={{ padding: 0, border: "none", background: "transparent", cursor: "pointer" }}
                >
                  <StepPill label={s.label} active={i === stepIndex} done={i < stepIndex} />
                </button>
                {i < steps.length - 1 && <span aria-hidden style={{ color: C.ink4, fontSize: 18 }}>→</span>}
              </span>
            ))}
          </div>
        </Section>

        {vertical === "creator" ? (
          <CreatorBody state={creatorState} onAction={say} />
        ) : (
          <BrandBody state={brandState} onAction={say} />
        )}

        {notice && (
          <p role="status" style={{ ...t.small, padding: "12px 18px", border: `1px dashed ${C.lineStrong}`, borderRadius: R.rmd, color: C.ink3 }}>
            {notice}
          </p>
        )}

        <p style={{ ...t.small, color: C.ink4 }}>
          Isolated design preview. Nothing here is linked to the live app.
        </p>
      </div>
    </main>
  );
}

function CreatorBody({ state, onAction }: { state: CreatorState; onAction: (m: string) => void }) {
  switch (state) {
    case "pending":
      return (
        <>
          <Section>
            <StatusBanner
              tone="pending"
              title="Application under review"
              body="A human reviewer is checking your application. You will get an email as soon as it is decided. No payment is needed at this stage."
            />
          </Section>
          <Section>
            <p style={{ ...t.label, marginBottom: 20 }}>What happens next</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
              <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Review</p><p style={{ ...t.small, margin: 0 }}>Usually within a few days. We never auto-approve.</p></Card>
              <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Email</p><p style={{ ...t.small, margin: 0 }}>Approval and rejection are always communicated by email.</p></Card>
              <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Plans</p><p style={{ ...t.small, margin: 0 }}>Plan choice appears here only after approval.</p></Card>
            </div>
          </Section>
        </>
      );
    case "changes":
      return (
        <Section>
          <StatusBanner tone="warn" title="Application needs changes" body="A reviewer left a note on your application. You can edit and resubmit as many times as needed." />
          <div style={{ marginTop: 32 }}>
            <button type="button" onClick={() => onAction("edit/resubmit flow (not wired in preview)")} style={primary}>
              Review feedback and resubmit
            </button>
          </div>
        </Section>
      );
    case "choose":
      return (
        <>
          <Section>
            <h1 style={{ ...t.pageTitle, marginBottom: 16 }}>You are approved</h1>
            <p style={{ ...t.body, maxWidth: 640 }}>
              Start free, upgrade when you are ready. You can switch or cancel at any time.
            </p>
          </Section>
          <Section>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 28, width: "100%" }}>
              <TierCard
                name="Free"
                price="₹0"
                period="forever"
                features={["4 videos a month", "720p uploads", "Community support"]}
                cta="Start free"
                badge={null}
                onCta={() => onAction("free start (not wired in preview)")}
              />
              <TierCard
                name="Silver"
                price="₹399"
                period="/ month"
                features={["20 videos a month", "1080p uploads", "Creator analytics", "Standard review queue"]}
                cta="Choose Silver"
                badge="Recommended"
                onCta={() => onAction("Silver checkout (not wired in preview)")}
              />
              <TierCard
                name="Gold"
                price="₹799"
                period="/ month"
                features={["60 videos a month", "1080p uploads", "Creator analytics", "Priority review queue", "Verified badge"]}
                cta="Choose Gold"
                badge={null}
                onCta={() => onAction("Gold checkout (not wired in preview)")}
              />
            </div>
            <p style={{ ...t.small, marginTop: 24, color: C.ink3 }}>
              You will only be charged when you choose a paid plan. Free stays free.
            </p>
          </Section>
        </>
      );
    case "active":
      return (
        <>
          <Section>
            <StatusBanner tone="ok" title="Your creator account is active" body="You are on Silver. Here is your month at a glance." />
          </Section>
          <Section>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 24 }}>
              <Card><p style={{ ...t.label, margin: "0 0 12px" }}>Videos this month</p><p style={{ ...t.metric, margin: 0 }}>0 / 20</p></Card>
              <Card><p style={{ ...t.label, margin: "0 0 12px" }}>Plan</p><p style={{ ...t.metric, margin: 0 }}>Silver</p></Card>
              <Card><p style={{ ...t.label, margin: "0 0 12px" }}>Renews</p><p style={{ ...t.metric, margin: 0 }}>5 Jan 2027</p></Card>
              <Card><p style={{ ...t.label, margin: "0 0 12px" }}>Queue</p><p style={{ ...t.metric, margin: 0 }}>Standard</p></Card>
            </div>
          </Section>
          <Section>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <button type="button" onClick={() => onAction("workspace (not wired in preview)")} style={primary}>
                Open workspace
              </button>
              <button type="button" onClick={() => onAction("upgrade to Gold (not wired in preview)")} style={ghost}>
                Switch to Gold
              </button>
            </div>
          </Section>
        </>
      );
    default:
      return (
        <>
          <Section>
            <h1 style={{ ...t.pageTitle, marginBottom: 20, maxWidth: 900 }}>
              Publish product videos people actually watch
            </h1>
            <p style={{ ...t.body, marginBottom: 36, maxWidth: 640 }}>
              Getnayi is a video-first shopping feed. Creators review products, earn from views, and keep full control
              of their content. It starts with a short application, not a payment.
            </p>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <button type="button" onClick={() => onAction("apply form (not wired in preview)")} style={primary}>
                Apply to become a creator
              </button>
              <button type="button" onClick={() => onAction("how it works (not wired in preview)")} style={ghost}>
                How it works
              </button>
            </div>
            <p style={{ ...t.small, marginTop: 20, color: C.ink3 }}>
              Free to apply. Plans appear only after approval.
            </p>
          </Section>
          <Section>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
              <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Apply</p><p style={{ ...t.small, margin: 0 }}>A short application about you and the content you want to make.</p></Card>
              <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Review</p><p style={{ ...t.small, margin: 0 }}>A human checks it. Approval is never automatic.</p></Card>
              <Card><p style={{ ...t.sectionTitle, margin: "0 0 8px" }}>Publish</p><p style={{ ...t.small, margin: 0 }}>Start free, upgrade when you are ready.</p></Card>
            </div>
          </Section>
        </>
      );
  }
}

function BrandBody({ state, onAction }: { state: BrandState; onAction: (m: string) => void }) {
  switch (state) {
    case "pending":
      return (
        <Section>
          <StatusBanner
            tone="pending"
            title="Brand application under review"
            body="We are reviewing your brand profile. You will hear from us by email. No payment is needed to apply."
          />
        </Section>
      );
    case "active":
      return (
        <>
          <Section>
            <StatusBanner tone="ok" title="Your brand is live" body="You can list deals and appear in the deals feed." />
          </Section>
          <Section>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <button type="button" onClick={() => onAction("brand dashboard (not wired in preview)")} style={primary}>
                Manage brand
              </button>
              <button type="button" onClick={() => onAction("deals (not wired in preview)")} style={ghost}>
                Open deals
              </button>
            </div>
          </Section>
        </>
      );
    default:
      return (
        <>
          <Section>
            <h1 style={{ ...t.pageTitle, marginBottom: 20, maxWidth: 900 }}>Put your products in front of shoppers</h1>
            <p style={{ ...t.body, marginBottom: 36, maxWidth: 640 }}>
              Brands list deals on Getnayi and get featured in the shopping feed. Start with a short application,
              no payment required.
            </p>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <button type="button" onClick={() => onAction("brand apply form (not wired in preview)")} style={primary}>
                Apply to become a brand
              </button>
              <button type="button" onClick={() => onAction("brand how it works (not wired in preview)")} style={ghost}>
                How it works
              </button>
            </div>
            <p style={{ ...t.small, marginTop: 20, color: C.ink3 }}>
              Free to apply. Deals open after approval.
            </p>
          </Section>
        </>
      );
  }
}

function TierCard({
  name,
  price,
  period,
  features,
  cta,
  badge,
  onCta,
}: {
  name: string;
  price: string;
  period: string;
  features: string[];
  cta: string;
  badge: string | null;
  onCta: () => void;
}) {
  const highlighted = badge !== null;
  return (
    <Card tone={highlighted ? "highlight" : "default"} style={{ display: "flex", flexDirection: "column", gap: 20, minHeight: 320 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: C.ink }}>{name}</p>
        {badge && (
          <span style={{ padding: "5px 12px", borderRadius: R.full, background: C.accentSoft, color: C.accent, fontSize: 13, fontWeight: 650 }}>
            {badge}
          </span>
        )}
      </div>
      <p style={{ margin: 0 }}>
        <span style={{ fontSize: 40, fontWeight: 750, letterSpacing: "-0.02em", color: C.ink }}>{price}</span>
        <span style={{ ...t.small, color: C.ink3 }}>{period}</span>
      </p>
      <ul style={{ ...t.small, margin: 0, paddingLeft: 20, color: C.ink2, display: "grid", gap: 10 }}>
        {features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <button type="button" onClick={onCta} style={highlighted ? primary : { ...ghost, marginTop: "auto" }}>
        {cta}
      </button>
    </Card>
  );
}
