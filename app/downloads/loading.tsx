export default function DownloadsLoading() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-24">
      {/* Back link skeleton */}
      <div className="skeleton-shimmer h-4 w-16 rounded mb-8" />

      {/* Heading skeleton */}
      <div className="flex items-center justify-between mb-12">
        <div>
          <div className="skeleton-shimmer h-10 w-48 rounded mb-2" />
          <div className="skeleton-shimmer h-5 w-64 rounded" />
        </div>
      </div>

      {/* File list skeletons */}
      <div className="space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between p-4 rounded-xl border" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
            <div className="flex items-center gap-3">
              <div className="skeleton-shimmer h-10 w-10 rounded" />
              <div>
                <div className="skeleton-shimmer h-5 w-48 rounded mb-1" />
                <div className="skeleton-shimmer h-4 w-24 rounded" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="skeleton-shimmer h-9 w-16 rounded-lg" />
              <div className="skeleton-shimmer h-9 w-16 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
