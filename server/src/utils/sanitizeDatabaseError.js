function addSecretVariants(secrets, value) {
  if (typeof value !== 'string' || value.length === 0) return;
  secrets.add(value);
  try {
    const decoded = decodeURIComponent(value);
    secrets.add(decoded);
    secrets.add(encodeURIComponent(decoded));
  } catch {
    // Malformed credentials still need their original text redacted.
  }
}

function collectSecrets(uri, environment) {
  const secrets = new Set();
  addSecretVariants(secrets, uri);

  const remainder = uri.replace(/^mongodb(?:\+srv)?:\/\//i, '');
  const authority = remainder.split(/[/?#]/)[0];
  // Query values can contain @ too; prefer the authority's credential separator.
  const at = authority.includes('@') ? authority.lastIndexOf('@') : remainder.lastIndexOf('@');
  if (at >= 0) {
    const credentials = remainder.slice(0, at);
    const colon = credentials.indexOf(':');
    addSecretVariants(secrets, credentials);
    addSecretVariants(secrets, colon < 0 ? credentials : credentials.slice(0, colon));
    if (colon >= 0) addSecretVariants(secrets, credentials.slice(colon + 1));
  }

  const address = remainder.slice(at + 1);
  const hosts = address.split(/[/?#]/)[0];
  for (const host of hosts.split(',')) {
    addSecretVariants(secrets, host);
    addSecretVariants(secrets, host.replace(/:\d+$/, ''));
  }
  const slash = address.indexOf('/');
  if (slash >= 0) addSecretVariants(secrets, address.slice(slash + 1).split(/[?#]/)[0]);

  const query = uri.indexOf('?');
  if (query >= 0) {
    for (const value of new URLSearchParams(uri.slice(query + 1)).values()) {
      addSecretVariants(secrets, value);
    }
  }

  for (const [key, value] of Object.entries(environment)) {
    if (/URI|URL|USER(?:NAME)?|PASS(?:WORD)?|SECRET|TOKEN|KEY|CREDENTIAL|CONNECTION_?STRING/i.test(key)) {
      addSecretVariants(secrets, value);
    }
  }

  return [...secrets].filter(Boolean).sort((left, right) => right.length - left.length);
}

export function sanitizeDatabaseError(error, uri = '', environment = process.env) {
  const secrets = collectSecrets(uri, environment);
  function sanitize(value, fallback) {
    if (typeof value !== 'string') return fallback;
    let text = value;
    for (const secret of secrets) {
      const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text.replace(new RegExp(escaped, 'gi'), '[REDACTED]');
    }
    return text
      .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, '[REDACTED_URI]')
      .replace(/\b[a-z][\w+.-]*:\/\/[^\s/@]+@[^\s"'<>]+/gi, '[REDACTED_URI]')
      .replace(/\b(?:[\w-]+\.)*mongodb\.net\b/gi, '[REDACTED_HOST]')
      .replace(/\b(password|passwd|pwd|username|user|token|secret|api[_-]?key)["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;}\]]+)/gi, '$1=[REDACTED]')
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
      .slice(0, 1200);
  }

  function summarize(value) {
    const result = {
      name: sanitize(value?.name, 'Error'),
      message: sanitize(value?.message, 'Database operation failed'),
    };
    if (typeof value?.code === 'number' && Number.isFinite(value.code)) result.code = value.code;
    if (typeof value?.code === 'string') result.code = sanitize(value.code);
    return result;
  }

  const result = summarize(error);
  // Driver topology objects contain hosts and credentials; select error fields only.
  const causes = [];
  if (error?.cause) causes.push(error.cause);
  if (error?.reason?.message) causes.push(error.reason);
  if (error?.reason?.servers instanceof Map) {
    for (const server of error.reason.servers.values()) {
      if (server.error) causes.push(server.error);
    }
  }
  for (const cause of [...causes]) {
    if (cause?.cause && cause.cause !== error) causes.push(cause.cause);
  }
  const summaries = [...new Set(causes.filter((cause) => cause !== error)
    .map((cause) => JSON.stringify(summarize(cause))))];
  if (summaries.length > 0) result.causes = summaries.slice(0, 3).map((value) => JSON.parse(value));
  return result;
}
