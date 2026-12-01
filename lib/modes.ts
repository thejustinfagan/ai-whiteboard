/** Output modes. Shared by the UI and the API so they can't drift apart. */
export const MODES = ['spec', 'wireframe', 'diagram', 'story'] as const;
export type Mode = (typeof MODES)[number];

export const MODE_LABELS: Record<Mode, { button: string; title: string; hint: string }> = {
  spec: {
    button: 'Spec',
    title: 'Functional Specification',
    hint: 'Numbered functional requirements, data flow, components',
  },
  wireframe: {
    button: 'Wireframe',
    title: 'Wireframe Analysis',
    hint: 'Layout, UI components, navigation, accessibility',
  },
  diagram: {
    button: 'Diagram',
    title: 'Architecture Documentation',
    hint: 'Services, data flow, scaling and security notes',
  },
  story: {
    button: 'Story',
    title: 'User Stories',
    hint: 'Epic, stories, acceptance criteria, estimates',
  },
};

export function isMode(value: unknown): value is Mode {
  return typeof value === 'string' && (MODES as readonly string[]).includes(value);
}
