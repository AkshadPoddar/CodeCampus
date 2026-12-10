export const difficulties = ['easy', 'medium', 'hard'];
export const statuses = ['draft', 'published', 'archived'];
export const sorts = [
  ['problemNumber:asc', 'Problem number'],
  ['problemNumber:desc', 'Problem number (descending)'],
  ['title:asc', 'Title (A–Z)'],
  ['title:desc', 'Title (Z–A)'],
  ['publishedAt:desc', 'Recently published'],
];
export const adminSorts = [...sorts, ['updatedAt:desc', 'Recently updated']];

export const displayLabel = (value) => value ? value[0].toUpperCase() + value.slice(1) : '';

export function libraryQuery(params, administrator) {
  const result = new URLSearchParams();
  const search = params.get('search')?.trim().slice(0, 100);
  if (search) result.set('search', search);
  if (difficulties.includes(params.get('difficulty'))) result.set('difficulty', params.get('difficulty'));
  if (params.get('topic')) result.set('topic', params.get('topic'));
  if (administrator && statuses.includes(params.get('status'))) result.set('status', params.get('status'));
  const sort = `${params.get('sort')}:${params.get('order') ?? 'asc'}`;
  if ((administrator ? adminSorts : sorts).some(([value]) => value === sort)) {
    const [field, order] = sort.split(':');
    result.set('sort', field);
    result.set('order', order);
  }
  if (/^[1-9]\d{0,5}$/.test(params.get('page') ?? '') && Number(params.get('page')) <= 100000) {
    result.set('page', params.get('page'));
  }
  return result;
}

export function updateLibraryQuery(current, changes) {
  const next = new URLSearchParams(current);
  if (!Object.hasOwn(changes, 'page')) next.delete('page');
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next;
}

export function libraryEmptyMessage(query, administrator) {
  if (['search', 'topic', 'difficulty', 'status'].some((name) => query.has(name))) return 'No problems match these filters.';
  if (Number(query.get('page')) > 1) return 'There are no problems on this page.';
  return administrator ? 'Create a draft to start your problem library.' : 'No problems have been published yet.';
}

export function lifecycleActions(status) {
  if (status === 'draft') return ['publish', 'archive'];
  if (status === 'published') return ['unpublish', 'archive'];
  if (status === 'archived') return ['restore'];
  return [];
}

export function safeLibrarySearch(search) {
  return typeof search === 'string' && search.startsWith('?') ? search : '';
}

export function accessRedirect(error) {
  if (error?.response?.status === 401) return '/login';
  if (error?.response?.status === 403) return '/unauthorized';
  return null;
}
