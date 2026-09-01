import { Compass, Upload, Search, Bell, User, Bookmark, GitCompare, Video } from "lucide-react";

const VARIANTS = [
  { id: "path", label: "Path · Discover / Trending", use: "/discover, /trending, /feed empty" },
  { id: "compare", label: "Compare · Side-by-side", use: "/compare empty" },
  { id: "saved", label: "Saved · Bookmarks / Alerts", use: "/saved, /alerts empty" },
  { id: "search", label: "Search · No results", use: "/search/results, /category, /discover empty" },
  { id: "inbox", label: "Inbox · Activity / Followers", use: "/activity, /profile/followers, /following" },
  { id: "profile", label: "Profile · Nothing here yet", use: "/profile tabs, /u/[username], /creator, /brand" },
  { id: "upload", label: "Upload · Create", use: "/upload illustrations" },
] as const;

export default function IllustrationsPage() {
  return (
    <div style={{ minHeight: "100vh", background: "#000", color: "#FFFFFF" }}>
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "32px 16px 48px" }}>
        <header style={{ marginBottom: 24 }}>
          <p style={{ fontSize: 11, letterSpacing: ".08em", color: "rgba(255,255,255,.48)", margin: 0 }}>
            DESIGN SYSTEM · ILLUSTRATIONS
          </p>
          <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-.02em", margin: "6px 0 0" }}>
            DiscoveryPath family · 7 variants
          </h1>
          <p style={{ fontSize: 13, lineHeight: 1.5, color: "rgba(255,255,255,.64)", margin: "8px 0 0", maxWidth: 560 }}>
            Built from Getnayi&apos;s real object — the <code style={{ color: "#F45D2D" }}>vertical video card</code> (play triangle + creator block) — composed per state: stacked for discover, side-by-side for compare, bookmarked for saved, under a lens for search, surrounded by activity for inbox, above an empty grid for profile, receiving an upload arrow for upload.
            One grammar: 2.5 subject / 2 support strokes, rounded corners, <code>ink-2</code> + <code>ink-3</code> neutrals, one small <code style={{ color: "#F45D2D" }}>accent</code> emphasis (80–90% neutral, 10–20% orange). Used on every empty state via <code>size 120</code> (100 on tight cards).
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <a href="/compare" style={{ fontSize: 12, fontWeight: 600, color: "#F45D2D", textDecoration: "none", border: "1px solid rgba(244,95,45,.24)", padding: "8px 12px", borderRadius: 999, background: "rgba(244,95,45,.08)" }}>
              /compare empty →
            </a>
            <a href="/saved" style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,.72)", textDecoration: "none", border: "1px solid rgba(255,255,255,.08)", padding: "8px 12px", borderRadius: 999 }}>
              /saved →
            </a>
            <a href="/activity" style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,.72)", textDecoration: "none", border: "1px solid rgba(255,255,255,.08)", padding: "8px 12px", borderRadius: 999 }}>
              /activity →
            </a>
          </div>
        </header>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: 12 }}>
          {VARIANTS.map((v) => (
            <div
              key={v.id}
              style={{
                background: "#111318",
                border: "1px solid rgba(255,255,255,.08)",
                borderRadius: 16,
                padding: 16,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 12,
              }}
            >
              <div
                style={{
                  width: "100%",
                  aspectRatio: "1.2",
                  display: "grid",
                  placeItems: "center",
                  background: "#000000",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,.06)",
                }}
              >
                <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Video size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
              </div>
              <div style={{ width: "100%", textAlign: "left" }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{v.label}</span>
                  <code style={{ fontSize: 11, color: "rgba(255,255,255,.48)", background: "rgba(255,255,255,.06)", padding: "2px 6px", borderRadius: 6 }}>
                    {v.id}
                  </code>
                </div>
                <p style={{ fontSize: 11, color: "rgba(255,255,255,.48)", margin: "6px 0 0", lineHeight: 1.4 }}>{v.use}</p>
                <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                  <span style={{ fontSize: 10, padding: "4px 8px", borderRadius: 999, background: "rgba(255,255,255,.06)", color: "rgba(255,255,255,.64)" }}>
                    120 · default
                  </span>
                  <span style={{ fontSize: 10, padding: "4px 8px", borderRadius: 999, background: "rgba(255,255,255,.06)", color: "rgba(255,255,255,.64)" }}>
                    animate 2.4s
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <section style={{ marginTop: 20, background: "#111318", border: "1px solid rgba(255,255,255,.08)", borderRadius: 16, padding: 16 }}>
          <h2 style={{ fontSize: 13, fontWeight: 700, margin: 0 }}>Anatomy check</h2>
          <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 12, lineHeight: 1.6, color: "rgba(255,255,255,.64)" }}>
            <li>
              One line weight everywhere: <code>2.5</code> subject strokes, <code>2</code> support strokes — rounded caps and joins, rounded corners
            </li>
            <li>
              Neutral hierarchy: <code>ink-2</code> subject + <code>ink-3</code> support · one small <code>accent</code> emphasis per variant (80–90% neutral, 10–20% orange)
            </li>
            <li>
              Motion: subtle SMIL opacity pulse on the accent emphasis · path variant adds a traveling dot on the dashed route
            </li>
            <li>
              Empty wrappers: <code>op-empty / fn-state / dc-empty / tr-empty / ct-empty / pf-empty</code> all now <code>flex column center gap12</code>
            </li>
          </ul>
          <div style={{ display: "flex", gap: 12, marginTop: 12, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 11, color: "rgba(255,255,255,.48)" }}>Sizes in use:</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "#000000", border: "1px solid rgba(255,255,255,.06)", borderRadius: 999, padding: "6px 10px" }}>
              <div style={{width:32,height:32,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><User size={14} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
              <code style={{ fontSize: 11 }}>64</code>
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "#000000", border: "1px solid rgba(255,255,255,.06)", borderRadius: 999, padding: "6px 10px" }}>
              <div style={{width:50,height:50,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Bell size={23} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
              <code style={{ fontSize: 11 }}>100 · tight cards</code>
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "#000000", border: "1px solid rgba(255,255,255,.06)", borderRadius: 999, padding: "6px 10px" }}>
              <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Compass size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
              <code style={{ fontSize: 11 }}>120 · default</code>
            </span>
          </div>
        </section>

        <p style={{ fontSize: 11, color: "rgba(255,255,255,.32)", marginTop: 16, textAlign: "center" }}>
          Route: <code>/illustrations</code> · File: <code>src/app/illustrations/page.tsx:1</code> · Motif: <code>src/components/illustrations/DiscoveryPath.tsx:17</code>
        </p>
      </div>
    </div>
  );
}
