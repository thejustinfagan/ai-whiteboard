/**
 * Turns raw Excalidraw elements into a compact, structured text description
 * (shapes with their labels, arrows with what they connect, free text notes).
 * This is sent to the AI alongside the image so it can read labels and
 * connections exactly instead of guessing from pixels.
 */

/** The minimal slice of an Excalidraw element that the client sends. */
export interface SceneElement {
  id: string;
  type: string;
  text?: string;
  name?: string | null;
  containerId?: string | null;
  frameId?: string | null;
  startBindingId?: string | null;
  endBindingId?: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
}

export const SHAPE_TYPES = new Set(['rectangle', 'ellipse', 'diamond', 'frame', 'image', 'embeddable', 'iframe']);
export const CONNECTOR_TYPES = new Set(['arrow', 'line']);

/** Pick only the fields we need from a full Excalidraw element. */
export function toSceneElement(el: any): SceneElement {
  return {
    id: String(el.id),
    type: String(el.type),
    text: typeof el.text === 'string' ? el.text : undefined,
    name: typeof el.name === 'string' ? el.name : null,
    containerId: el.containerId ?? null,
    frameId: el.frameId ?? null,
    startBindingId: el.startBinding?.elementId ?? null,
    endBindingId: el.endBinding?.elementId ?? null,
    x: Math.round(Number(el.x) || 0),
    y: Math.round(Number(el.y) || 0),
    width: Math.round(Number(el.width) || 0),
    height: Math.round(Number(el.height) || 0),
  };
}

function clean(text: string | undefined | null): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

export interface SceneSummary {
  text: string;
  shapeCount: number;
  connectorCount: number;
  textCount: number;
}

/**
 * Build the human/AI-readable summary. Output is deterministic
 * (sorted top-to-bottom, left-to-right) so the same drawing always
 * produces the same prompt.
 */
export function summarizeScene(elements: SceneElement[]): SceneSummary {
  const byId = new Map(elements.map((el) => [el.id, el]));

  // Labels that live inside a shape or on an arrow (Excalidraw "bound text").
  const boundLabels = new Map<string, string>();
  for (const el of elements) {
    if (el.type === 'text' && el.containerId && clean(el.text)) {
      const prev = boundLabels.get(el.containerId);
      boundLabels.set(el.containerId, prev ? `${prev} ${clean(el.text)}` : clean(el.text));
    }
  }

  const readingOrder = (a: SceneElement, b: SceneElement) => a.y - b.y || a.x - b.x;

  const shapes = elements.filter((el) => SHAPE_TYPES.has(el.type)).sort(readingOrder);
  const connectors = elements.filter((el) => CONNECTOR_TYPES.has(el.type)).sort(readingOrder);
  const freeText = elements
    .filter((el) => el.type === 'text' && !el.containerId && clean(el.text))
    .sort(readingOrder);
  const freehand = elements.filter((el) => el.type === 'freedraw').length;

  // Stable short names (S1, S2...) so arrows can refer to unlabeled shapes.
  const shapeName = new Map<string, string>();
  shapes.forEach((el, i) => shapeName.set(el.id, `S${i + 1}`));

  const describe = (id: string | null | undefined): string => {
    if (!id) return '(nothing)';
    const target = byId.get(id);
    if (!target) return '(unknown)';
    const label = boundLabels.get(id) || clean(target.name) || clean(target.text);
    const ref = shapeName.get(id) ?? target.type;
    return label ? `${ref} "${label}"` : ref;
  };

  const lines: string[] = [];

  if (shapes.length) {
    lines.push('Shapes (top-to-bottom, left-to-right):');
    for (const el of shapes) {
      const label = boundLabels.get(el.id) || clean(el.name);
      const parent = el.frameId && byId.get(el.frameId) ? ` inside ${describe(el.frameId)}` : '';
      lines.push(
        `- ${shapeName.get(el.id)} ${el.type}${label ? ` "${label}"` : ' (no label)'}` +
          ` at (${el.x}, ${el.y}) size ${el.width}x${el.height}${parent}`,
      );
    }
  }

  if (connectors.length) {
    lines.push('', 'Connections:');
    for (const el of connectors) {
      const label = boundLabels.get(el.id);
      const kind = el.type === 'arrow' ? '->' : '--';
      if (el.startBindingId || el.endBindingId) {
        lines.push(`- ${describe(el.startBindingId)} ${kind} ${describe(el.endBindingId)}${label ? ` [label: "${label}"]` : ''}`);
      } else {
        lines.push(`- unattached ${el.type} at (${el.x}, ${el.y})${label ? ` [label: "${label}"]` : ''}`);
      }
    }
  }

  if (freeText.length) {
    lines.push('', 'Free-standing text / notes:');
    for (const el of freeText) {
      lines.push(`- "${clean(el.text)}" at (${el.x}, ${el.y})`);
    }
  }

  if (freehand) {
    lines.push('', `Freehand strokes: ${freehand} (see image)`);
  }

  return {
    text: lines.length ? lines.join('\n') : '(no structured elements — rely on the image)',
    shapeCount: shapes.length,
    connectorCount: connectors.length,
    textCount: elements.filter((el) => el.type === 'text' && clean(el.text)).length,
  };
}

/**
 * Given the full scene and the ids the user selected, return the selected
 * elements plus everything attached to them (labels inside shapes, text on
 * arrows, children of selected frames). Used for "Selection only" generation.
 */
export function expandSelection<T extends { id: string; containerId?: string | null; frameId?: string | null }>(
  elements: readonly T[],
  selectedIds: ReadonlySet<string>,
): T[] {
  if (selectedIds.size === 0) return [...elements];
  const keep = new Set(selectedIds);
  for (const el of elements) {
    if ((el.containerId && keep.has(el.containerId)) || (el.frameId && keep.has(el.frameId))) keep.add(el.id);
  }
  // Second pass: labels of shapes that were pulled in via a frame.
  for (const el of elements) {
    if (el.containerId && keep.has(el.containerId)) keep.add(el.id);
  }
  return elements.filter((el) => keep.has(el.id));
}
