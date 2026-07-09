export default function PostDetailLoading() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-24">
      <div className="skeleton-shimmer h-4 w-16 mb-8" />
      <div className="p-8 mb-8 border" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
        <div className="skeleton-shimmer h-8 w-3/4 mb-4" />
        <div className="flex items-center gap-3 mb-8 pb-8" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <div className="skeleton-shimmer h-4 w-20" />
          <div className="skeleton-shimmer h-4 w-32" />
        </div>
        <div className="space-y-2 mb-8">
          <div className="skeleton-shimmer h-4 w-full" />
          <div className="skeleton-shimmer h-4 w-full" />
          <div className="skeleton-shimmer h-4 w-2/3" />
        </div>
        <div className="flex items-center gap-3 pt-6" style={{ borderTop: '1px solid var(--color-hairline)' }}>
          <div className="skeleton-shimmer h-9 w-20" />
          <div className="skeleton-shimmer h-9 w-20" />
        </div>
      </div>
      <div className="p-8 border" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
        <div className="skeleton-shimmer h-5 w-24 mb-6" />
        <div className="space-y-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="pb-5" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
              <div className="flex items-center gap-2 mb-2">
                <div className="skeleton-shimmer h-4 w-16" />
                <div className="skeleton-shimmer h-4 w-28" />
              </div>
              <div className="skeleton-shimmer h-4 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
