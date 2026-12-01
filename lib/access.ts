import { createHash, timingSafeEqual } from 'node:crypto';

export function accessCodeRequired(): boolean {
  return Boolean(process.env.ACCESS_CODE);
}

/** Constant-time comparison so the code can't be guessed by timing. */
export function checkAccessCode(provided: string | null): boolean {
  const expected = process.env.ACCESS_CODE;
  if (!expected) return true;
  if (!provided) return false;
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}
