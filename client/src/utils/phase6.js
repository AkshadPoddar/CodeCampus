export const categories = ['foundations', 'general', 'company-style'];
export const enrollmentStatuses = ['active', 'paused', 'left'];
export const phase6PageSize = 20;
export const label = (value) => typeof value === 'string' ? value.replaceAll('-', ' ').replace(/^./, (letter) => letter.toUpperCase()) : '';
export const problemPath = (slug) => `/problems/${encodeURIComponent(slug)}`;
export const percentage = (value) => Number.isFinite(value) ? `${value.toFixed(1)}%` : 'Not applicable';

export function dateTime(value, timezone) {
  if (!value) return '—';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  try { return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', ...(timezone && { timeZone: timezone }) }).format(date); }
  catch { return date.toLocaleString(); }
}

export function phase6Error(error, now = Date.now()) {
  const status = error?.response?.status;
  const data = error?.response?.data;
  const fields = [400, 409].includes(status) && Array.isArray(data?.errors) ? data.errors.filter((issue) => typeof issue.message === 'string') : [];
  let retryAt = data?.retryAt;
  if (!retryAt) {
    const header = error?.response?.headers?.['retry-after'];
    if (header != null && /^\d+$/.test(String(header))) {
      const retry = new Date(now + Number(header) * 1000);
      if (Number.isFinite(retry.getTime())) retryAt = retry.toISOString();
    }
    else if (header && Number.isFinite(Date.parse(header))) retryAt = new Date(header).toISOString();
  }
  const messages = { 400: 'Check the highlighted values and try again.', 401: 'Your session has ended. Sign in again.',
    403: 'You do not have permission for this action.', 404: 'This resource is unavailable.',
    409: 'This action conflicts with the current data. Reload before making another change.',
    413: 'The submitted content exceeds the allowed size.',
    429: 'Too many requests. Please try again when the server permits it.' };
  return { status, fields, retryAt: status === 429 && retryAt && Number.isFinite(Date.parse(retryAt)) ? retryAt : null,
    message: status >= 500 ? 'CodeCampus is temporarily unavailable. Try again shortly.'
      : messages[status] ? (typeof data?.message === 'string' ? data.message : messages[status])
        : 'Could not reach CodeCampus. Check your connection and try again.' };
}

export function nextPage(page, pagination, direction) {
  if (direction === 1 && pagination?.hasNextPage) return Math.min(1000, page + 1);
  if (direction === -1 && pagination?.hasPreviousPage) return Math.max(1, page - 1);
  return page;
}
