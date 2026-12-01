import { isMode, type Mode } from './modes';
import type { SceneElement } from './scene';

/** Limits. Claude accepts images up to 5 MB; base64 adds ~33%. */
export const LIMITS = {
  maxImageBase64Chars: 6_800_000,
  maxElements: 5_000,
  maxTextPerElement: 5_000,
  maxInstructionsChars: 2_000,
};

export const IMAGE_TYPES = ['image/png', 'image/jpeg'] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

export interface GenerateRequest {
  image: string;
  imageType: ImageType;
  mode: Mode;
  elements: SceneElement[];
  instructions: string;
}

export type ValidationResult = { ok: true; value: GenerateRequest } | { ok: false; error: string };

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

export function validateGenerateRequest(body: unknown): ValidationResult {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Request body must be a JSON object.' };
  const { image, imageType, mode, elements, instructions } = body as Record<string, unknown>;

  if (!isMode(mode)) return { ok: false, error: 'Unknown mode. Use spec, wireframe, diagram or story.' };

  if (typeof image !== 'string' || image.length === 0) return { ok: false, error: 'Missing sketch image.' };
  if (image.length > LIMITS.maxImageBase64Chars) {
    return { ok: false, error: 'Sketch image is too large. Try selecting part of the drawing.' };
  }
  // Check a prefix only — a full regex over megabytes is slow and the API validates the rest.
  if (!BASE64_RE.test(image.slice(0, 1000).replace(/=+$/, '') || 'x')) {
    return { ok: false, error: 'Sketch image is not valid base64 image data.' };
  }

  const type = imageType ?? 'image/png';
  if (!(IMAGE_TYPES as readonly unknown[]).includes(type)) {
    return { ok: false, error: 'Image must be PNG or JPEG.' };
  }

  if (!Array.isArray(elements)) return { ok: false, error: 'Missing sketch elements.' };
  if (elements.length === 0) return { ok: false, error: 'The canvas is empty. Draw something first.' };
  if (elements.length > LIMITS.maxElements) {
    return { ok: false, error: `Too many elements (max ${LIMITS.maxElements}). Try selecting part of the drawing.` };
  }

  const cleanElements: SceneElement[] = [];
  for (const raw of elements) {
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'Invalid element in sketch.' };
    const el = raw as Record<string, unknown>;
    if (typeof el.id !== 'string' || typeof el.type !== 'string') {
      return { ok: false, error: 'Each element needs an id and type.' };
    }
    const str = (v: unknown) => (typeof v === 'string' ? v : null);
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    cleanElements.push({
      id: el.id,
      type: el.type,
      text: typeof el.text === 'string' ? el.text.slice(0, LIMITS.maxTextPerElement) : undefined,
      name: str(el.name),
      containerId: str(el.containerId),
      frameId: str(el.frameId),
      startBindingId: str(el.startBindingId),
      endBindingId: str(el.endBindingId),
      x: num(el.x),
      y: num(el.y),
      width: num(el.width),
      height: num(el.height),
    });
  }

  if (instructions !== undefined && typeof instructions !== 'string') {
    return { ok: false, error: 'Instructions must be text.' };
  }
  const instr = (instructions ?? '') as string;
  if (instr.length > LIMITS.maxInstructionsChars) {
    return { ok: false, error: `Extra context is too long (max ${LIMITS.maxInstructionsChars} characters).` };
  }

  return { ok: true, value: { image, imageType: type as ImageType, mode, elements: cleanElements, instructions: instr } };
}
