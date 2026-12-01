import { describe, expect, it } from 'vitest';
import { LIMITS, validateGenerateRequest } from '@/lib/validate';

const good = {
  image: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  mode: 'spec',
  elements: [{ id: 'a', type: 'rectangle', x: 0, y: 0, width: 10, height: 10 }],
};

describe('validateGenerateRequest', () => {
  it('accepts a valid request and defaults imageType/instructions', () => {
    const r = validateGenerateRequest(good);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.imageType).toBe('image/png');
      expect(r.value.instructions).toBe('');
    }
  });

  it.each([
    [{ ...good, mode: 'poem' }, /Unknown mode/],
    [{ ...good, image: '' }, /Missing sketch image/],
    [{ ...good, image: 'not base64!!' }, /not valid base64/],
    [{ ...good, image: 'A'.repeat(LIMITS.maxImageBase64Chars + 1) }, /too large/],
    [{ ...good, imageType: 'image/gif' }, /PNG or JPEG/],
    [{ ...good, elements: [] }, /canvas is empty/],
    [{ ...good, elements: [{ type: 'rectangle' }] }, /id and type/],
    [{ ...good, instructions: 'x'.repeat(LIMITS.maxInstructionsChars + 1) }, /too long/],
    [null, /JSON object/],
  ])('rejects bad input %#', (body, msg) => {
    const r = validateGenerateRequest(body);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(msg);
  });

  it('strips unknown element fields and truncates long text', () => {
    const r = validateGenerateRequest({
      ...good,
      elements: [{ id: 't', type: 'text', text: 'y'.repeat(LIMITS.maxTextPerElement + 50), evil: '<script>' }],
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.elements[0]).not.toHaveProperty('evil');
      expect(r.value.elements[0].text).toHaveLength(LIMITS.maxTextPerElement);
    }
  });
});
