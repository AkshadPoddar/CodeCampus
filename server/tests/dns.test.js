import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:dns', () => ({ default: { setServers: vi.fn() } }));

import dns from 'node:dns';
import { configureDns } from '../src/config/dns.js';

describe('optional development DNS configuration', () => {
  let logger;
  beforeEach(() => {
    vi.resetAllMocks();
    logger = { info: vi.fn(), warn: vi.fn() };
  });

  it.each([undefined, []])('leaves the default resolver untouched when not configured: %j', (dnsServers) => {
    expect(configureDns({ nodeEnv: 'development', dnsServers }, logger)).toBe(false);
    expect(dns.setServers).not.toHaveBeenCalled();
    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('applies only the configured resolver addresses in development', () => {
    const dnsServers = ['192.0.2.1', '2001:db8::1'];
    expect(configureDns({ nodeEnv: 'development', dnsServers }, logger)).toBe(true);
    expect(dns.setServers).toHaveBeenCalledExactlyOnceWith(dnsServers);
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('[dns] Development DNS override applied.');
  });

  it.each(['production', 'test', undefined])('does not override the resolver in %s mode', (nodeEnv) => {
    expect(configureDns({ nodeEnv, dnsServers: ['192.0.2.1'] }, logger)).toBe(false);
    expect(dns.setServers).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it('fails safely before startup when Node rejects the override', () => {
    dns.setServers.mockImplementation(() => { throw new Error('unsafe diagnostic data'); });
    expect(() => configureDns({ nodeEnv: 'development', dnsServers: ['192.0.2.1'] }, logger))
      .toThrow('Unable to apply DNS_SERVERS. Check the resolver configuration.');
    expect(logger.info).not.toHaveBeenCalled();
  });
});
