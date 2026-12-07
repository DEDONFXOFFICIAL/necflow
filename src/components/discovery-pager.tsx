import { ChevronLeft, ChevronRight } from 'lucide-react';

export function DiscoveryPager({
  page,
  last,
  setPage,
}: {
  page: number;
  last: number;
  setPage: (value: number) => void;
}) {
  return (
    <nav className="pagination" aria-label="Results pagination">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => setPage(page - 1)}
      >
        <ChevronLeft size={16} />
      </button>
      <span>
        {page} / {last}
      </span>
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= last}
        onClick={() => setPage(page + 1)}
      >
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}
