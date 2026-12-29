// Shown the instant a dashboard link is clicked, while the page waits on Instagram and Redis.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="loading">
      <div className="skeleton" style={{ height: 32, width: 220 }} />
      <div className="skeleton" style={{ height: 196 }} />
      <div className="skeleton" style={{ height: 320 }} />
    </div>
  );
}
