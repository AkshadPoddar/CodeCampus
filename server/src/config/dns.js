import dns from 'node:dns';

export function configureDns({ nodeEnv, dnsServers = [] }, logger = console) {
  if (dnsServers.length === 0) return false;
  if (nodeEnv !== 'development') {
    logger.warn('[dns] DNS_SERVERS is ignored outside development.');
    return false;
  }

  try {
    // Configure the process-wide resolver before any MongoDB SRV/TXT queries.
    dns.setServers(dnsServers);
  } catch {
    throw new Error('Unable to apply DNS_SERVERS. Check the resolver configuration.');
  }

  logger.info('[dns] Development DNS override applied.');
  return true;
}
