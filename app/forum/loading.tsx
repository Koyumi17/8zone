export default function ForumLoading() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-24">
      {/* Back link skeleton */}
      <div className="skeleton-shimmer h-4 w-16 mb-8" />

      {/* Heading skeleton */}
      <div className="flex items-center justify-between mb-12">
        <div>
          <div className="skeleton-shimmer h-10 w-48 mb-2" />
          <div className="skeleton-shimmer h-5 w-64" />
        </div>
        <div className="skeleton-shimmer h-10 w-20" />
      </div>

      {/* Post card skeletons */}
      <div className="space-y-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="p-6 border" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
            <div className="skeleton-shimmer h-6 w-3/4 mb-2" />
            <div className="space-y-1.5 mb-4">
              <div className="skeleton-shimmer h-4 w-full" />
              <div className="skeleton-shimmer h-4 w-2/3" />
            </div>
            <div className="flex items-center gap-4">
              <div className="skeleton-shimmer h-4 w-20" />
              <div className="skeleton-shimmer h-4 w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
