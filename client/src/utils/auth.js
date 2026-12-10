export function dashboardPath(role) {
  return `/${role}/dashboard`;
}

export function passwordError(password) {
  if (Array.from(password).length < 8) return 'Use at least 8 characters for your password.';
  if (new TextEncoder().encode(password).length > 72) return 'Use at most 72 UTF-8 bytes for your password.';
  return '';
}

export function authRequestError(error, fallback) {
  const response = error.response?.data;
  if (response?.errors?.length) {
    return response.errors.map(({ field, message }) => field ? `${field}: ${message}` : message).join('. ');
  }
  return response?.message || fallback;
}
