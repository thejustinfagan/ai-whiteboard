import { describe, expect, it } from 'vitest';
import { RateLimiter, clientIp } from '@/lib/rateLimit';

describe('RateLimiter', () => {
  it('allows up to the limit then asks the caller to wait', () => {
    const rl = new RateLimiter(2, 60_000);
    expect(rl.check('ip', 0)).toBe(0);
    expect(rl.check('ip', 1)).toBe(0);
    expect(rl.check('ip', 2)).toBe(60);
    expect(rl.check('other', 2)).toBe(0);
    expect(rl.check('ip', 60_001)).toBe(0);
  });
  it('is disabled when limit is 0', () => {
    const rl = new RateLimiter(0);
    for (let i = 0; i < 100; i++) expect(rl.check('ip')).toBe(0);
  });
});

describe('clientIp', () => {
  it('uses the first x-forwarded-for address', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }))).toBe('1.2.3.4');
    expect(clientIp(new Headers())).toBe('unknown');
  });
});
