import { ArrowLeft, ArrowRight } from 'lucide-react';

export function Pagination({ metadata, setPage, label = 'Problem pages' }) {
  const { hasPreviousPage, hasNextPage, page, totalPages } = metadata;
  if (totalPages <= 1 && page <= 1) return null;
  return <nav className="problem-pagination" aria-label={label}>
    <button className="problem-button" type="button" disabled={!hasPreviousPage} onClick={() => setPage(page - 1)}>
      <ArrowLeft size={15} aria-hidden="true" /> Previous
    </button>
    <span>Page {page} of {Math.max(totalPages, 1)}</span>
    <button className="problem-button" type="button" disabled={!hasNextPage} onClick={() => setPage(page + 1)}>
      Next <ArrowRight size={15} aria-hidden="true" />
    </button>
  </nav>;
}
