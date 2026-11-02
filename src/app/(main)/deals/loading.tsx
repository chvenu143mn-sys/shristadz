export default function DealsLoading() {
  return (
    <div role="status" aria-label="Loading deals" style={{ minHeight: "100dvh", background: "var(--color-bg)" }}>
      <div className="dl-root">
        <div className="dl-shell">
          <div className="dl-skeleton">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="dl-sk-card" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
