export default function MessagesLoading() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-24">
      <div className="skeleton-shimmer h-4 w-16 rounded mb-8" />
      <div className="flex items-center justify-between mb-10">
        <div className="skeleton-shimmer h-10 w-40 rounded" />
        <div className="skeleton-shimmer h-5 w-20 rounded" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="rounded-xl p-5 border flex items-start gap-3" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
            <div className="skeleton-shimmer w-10 h-10 rounded-full flex-shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between">
                <div className="skeleton-shimmer h-4 w-20 rounded" />
                <div className="skeleton-shimmer h-4 w-32 rounded" />
              </div>
              <div className="skeleton-shimmer h-4 w-48 rounded" />
              <div className="skeleton-shimmer h-4 w-full rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
