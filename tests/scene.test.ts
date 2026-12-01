import { describe, expect, it } from 'vitest';
import { expandSelection, summarizeScene, toSceneElement, type SceneElement } from '@/lib/scene';

const base = { x: 0, y: 0, width: 100, height: 50 };
const el = (o: Partial<SceneElement> & { id: string; type: string }): SceneElement => ({ ...base, ...o });

describe('summarizeScene', () => {
  it('labels shapes with their bound text and describes arrow connections', () => {
    const elements = [
      el({ id: 'a', type: 'rectangle', x: 0, y: 0 }),
      el({ id: 'a-label', type: 'text', text: 'Web App', containerId: 'a' }),
      el({ id: 'b', type: 'rectangle', x: 300, y: 0 }),
      el({ id: 'b-label', type: 'text', text: 'API\nServer', containerId: 'b' }),
      el({ id: 'arr', type: 'arrow', startBindingId: 'a', endBindingId: 'b' }),
      el({ id: 'arr-label', type: 'text', text: 'REST', containerId: 'arr' }),
      el({ id: 'note', type: 'text', text: 'Must support SSO', x: 0, y: 200 }),
    ];
    const summary = summarizeScene(elements);
    expect(summary.text).toContain('S1 rectangle "Web App"');
    expect(summary.text).toContain('S2 rectangle "API Server"');
    expect(summary.text).toContain('S1 "Web App" -> S2 "API Server" [label: "REST"]');
    expect(summary.text).toContain('"Must support SSO"');
    expect(summary.shapeCount).toBe(2);
    expect(summary.connectorCount).toBe(1);
  });

  it('handles unlabeled shapes, unattached arrows and freehand', () => {
    const summary = summarizeScene([
      el({ id: 'a', type: 'ellipse' }),
      el({ id: 'l', type: 'line', x: 5, y: 5 }),
      el({ id: 'f', type: 'freedraw' }),
    ]);
    expect(summary.text).toContain('S1 ellipse (no label)');
    expect(summary.text).toContain('unattached line');
    expect(summary.text).toContain('Freehand strokes: 1');
  });

  it('returns a fallback for an empty scene', () => {
    expect(summarizeScene([]).text).toMatch(/rely on the image/);
  });

  it('is deterministic regardless of element order', () => {
    const els = [el({ id: 'a', type: 'rectangle', y: 100 }), el({ id: 'b', type: 'diamond', y: 0 })];
    expect(summarizeScene(els).text).toBe(summarizeScene([...els].reverse()).text);
  });
});

describe('toSceneElement', () => {
  it('extracts binding ids and rounds numbers', () => {
    const out = toSceneElement({
      id: 'x', type: 'arrow', x: 1.6, y: 2.2, width: 3.5, height: 4,
      startBinding: { elementId: 's' }, endBinding: { elementId: 'e' }, strokeColor: '#000',
    });
    expect(out).toMatchObject({ id: 'x', startBindingId: 's', endBindingId: 'e', x: 2, y: 2 });
    expect(out).not.toHaveProperty('strokeColor');
  });
});

describe('expandSelection', () => {
  const scene = [
    { id: 'frame', type: 'frame' },
    { id: 'box', type: 'rectangle', frameId: 'frame' },
    { id: 'box-label', type: 'text', containerId: 'box' },
    { id: 'other', type: 'rectangle' },
  ];
  it('pulls in labels and frame children', () => {
    expect(expandSelection(scene, new Set(['frame'])).map((e) => e.id)).toEqual(['frame', 'box', 'box-label']);
  });
  it('returns everything when nothing is selected', () => {
    expect(expandSelection(scene, new Set())).toHaveLength(4);
  });
});
