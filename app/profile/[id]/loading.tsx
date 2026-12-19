export default function UserProfileLoading() {
  return (
    <div className="page-shell page-shell--narrow">
      <div className="skeleton-shimmer h-4 w-12 rounded mb-8" />
      <div className="flex flex-col items-center mb-8">
        <div className="skeleton-shimmer w-32 h-32 rounded-full" />
      </div>
      <div className="space-y-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
            <div className="skeleton-shimmer h-3 w-12 rounded mb-1" />
            <div className="skeleton-shimmer h-6 w-32 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}
