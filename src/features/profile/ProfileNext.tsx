"use client";
import "./profile.css";
export function ProfileNext({ me, postVideos, likedVideos, savedVideos }: any) {
  return (
    <div className="pf-root">
      <div className="pf-shell">
        <div className="pf-header"><span style={{ fontWeight: 700 }}>{me?.username || "profile"}</span><span style={{ color: "var(--pf-ink2)", fontSize: 13 }}>⋯</span></div>
        <div style={{ display: "flex", gap: 16, marginTop: 16 }}>
          <div className="pf-avatar" />
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{me?.name || me?.username}</div>
            <div style={{ fontSize: 13, color: "var(--pf-ink2)" }}>@{me?.username} · {me?.followers ?? 0} followers</div>
          </div>
        </div>
        <div className="pf-stats"><div className="pf-stat"><strong>{postVideos?.length ?? 0}</strong><br /><span>posts</span></div><div className="pf-stat"><strong>{likedVideos?.length ?? 0}</strong><br /><span>liked</span></div><div className="pf-stat"><strong>{savedVideos?.length ?? 0}</strong><br /><span>saved</span></div></div>
        <div className="pf-tabs"><button className="pf-tab active">Posts</button><button className="pf-tab">Liked</button><button className="pf-tab">Saved</button></div>
        <div className="pf-grid">
          {(postVideos || []).slice(0, 6).map((v: any) => (
            <div key={v.id} className="pf-card"><img src={v.thumbnailUrl || v.posterUrl} alt="" /></div>
          ))}
        </div>
      </div>
    </div>
  );
}
