import { useEffect, useId, useState } from 'react';
import { Search } from 'lucide-react';
import { adminSorts, difficulties, displayLabel, sorts, statuses } from '../../utils/problems.js';

export function ProblemFilters({ query, topics, administrator, onChange, onClear }) {
  const fieldId = useId();
  const savedSearch = query.get('search') ?? '';
  const [search, setSearch] = useState({ baseline: savedSearch, text: savedSearch });
  if (search.baseline !== savedSearch) setSearch({ baseline: savedSearch, text: savedSearch });

  useEffect(() => {
    const text = search.text.trim();
    if (search.baseline !== savedSearch || text === savedSearch) return undefined;
    const timer = setTimeout(() => onChange({ search: text }, { replace: true }), 300);
    return () => clearTimeout(timer);
  }, [search, savedSearch, onChange]);

  function clear() {
    setSearch({ baseline: '', text: '' });
    onClear();
  }

  function setFilter(changes) {
    onChange({ ...changes, search: search.text.trim() });
  }

  return <form className="problem-filters problem-panel" onSubmit={(event) => {
    event.preventDefault();
    setFilter({});
  }}>
    <label className="problem-field problem-search">
      Search by title
      <span><Search size={16} aria-hidden="true" />
        <input type="search" value={search.text} maxLength={100}
          onChange={(event) => setSearch({ baseline: savedSearch, text: event.target.value })} />
      </span>
    </label>
    <div className="problem-field"><label htmlFor={`${fieldId}-difficulty`}>Difficulty</label>
      <select id={`${fieldId}-difficulty`} value={query.get('difficulty') ?? ''} onChange={(event) => setFilter({ difficulty: event.target.value })}>
        <option value="">All difficulties</option>
        {difficulties.map((value) => <option key={value} value={value}>{displayLabel(value)}</option>)}
      </select>
    </div>
    <div className="problem-field"><label htmlFor={`${fieldId}-topic`}>Topic</label>
      <select id={`${fieldId}-topic`} value={query.get('topic') ?? ''} onChange={(event) => setFilter({ topic: event.target.value })}>
        <option value="">All topics</option>
        {topics.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    {administrator && <div className="problem-field"><label htmlFor={`${fieldId}-status`}>Status</label>
      <select id={`${fieldId}-status`} value={query.get('status') ?? ''} onChange={(event) => setFilter({ status: event.target.value })}>
        <option value="">All statuses</option>
        {statuses.map((value) => <option key={value} value={value}>{displayLabel(value)}</option>)}
      </select>
    </div>}
    <div className="problem-field"><label htmlFor={`${fieldId}-sort`}>Sort by</label>
      <select id={`${fieldId}-sort`} value={`${query.get('sort') ?? 'problemNumber'}:${query.get('order') ?? 'asc'}`} onChange={(event) => {
        const [sort, order] = event.target.value.split(':');
        setFilter({ sort, order });
      }}>
        {(administrator ? adminSorts : sorts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    <button type="button" className="problem-link" onClick={clear}>Clear filters</button>
  </form>;
}
