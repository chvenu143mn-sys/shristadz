export default function VideoLoading() {
  return (
    <div className="vp-page" role="status" aria-label="Loading video">
      <div className="vp-page-skel">
        <span className="vp-skel vp-skel-stage">
          <span className="vp-shimmer" />
        </span>
        <span className="vp-skel-row">
          <span className="vp-skel vp-skel-ava">
            <span className="vp-shimmer" />
          </span>
          <span className="vp-skel-stack">
            <span className="vp-skel vp-skel-line">
              <span className="vp-shimmer" />
            </span>
            <span className="vp-skel vp-skel-line vp-skel-line--mid">
              <span className="vp-shimmer" />
            </span>
          </span>
        </span>
        <span className="vp-skel vp-skel-block">
          <span className="vp-shimmer" />
        </span>
        <span className="vp-skel vp-skel-line vp-skel-line--wide">
          <span className="vp-shimmer" />
        </span>
        <span className="vp-skel vp-skel-line">
          <span className="vp-shimmer" />
        </span>
      </div>
    </div>
  );
}
