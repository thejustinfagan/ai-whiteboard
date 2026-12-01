import { describe, expect, it } from 'vitest';
import { MODES } from '@/lib/modes';
import { MODE_PROMPTS, buildUserPrompt } from '@/lib/prompts';

describe('prompts', () => {
  it('has a prompt for every mode', () => {
    for (const m of MODES) expect(MODE_PROMPTS[m].length).toBeGreaterThan(50);
  });
  it('spec mode asks for numbered functional requirements', () => {
    expect(MODE_PROMPTS.spec).toMatch(/FR-1/);
  });
  it('wraps sketch data and author context in tags, omitting empty context', () => {
    const p = buildUserPrompt('story', 'S1 rectangle', '  offline first  ');
    expect(p).toContain('<sketch_elements>\nS1 rectangle\n</sketch_elements>');
    expect(p).toContain('<author_context>\noffline first\n</author_context>');
    expect(buildUserPrompt('story', 'S1', '')).not.toContain('author_context');
  });
});
