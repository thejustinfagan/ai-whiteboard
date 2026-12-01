# AI Whiteboard — Audit & Functional Requirements

_Last updated: 2026-12-01_

## 1. Audit findings (before this update)

| # | Severity | Finding | Status |
|---|----------|---------|--------|
| A-1 | 🔴 Blocker | `npm run build` failed: `package.json` had `"type": "module"` but `next.config.js` / `postcss.config.js` used CommonJS. App could not build or deploy. | ✅ Fixed |
| A-2 | 🔴 Blocker | Tailwind v4 was installed with v3-style config (`@tailwind` directives, `tailwindcss` PostCSS plugin). Styles would not compile. | ✅ Fixed (migrated to v4) |
| A-3 | 🔴 Blocker | `excalidrawAPI.exportToBlob()` does not exist on the Excalidraw API object — every "Generate" click would have thrown. | ✅ Fixed (uses the package's `exportToBlob`) |
| A-4 | 🔴 Blocker | Model id `claude-sonnet-4` is not a valid model id — every AI call would fail. | ✅ Fixed (`claude-opus-5-5`, configurable) |
| A-5 | 🔴 Blocker | No TypeScript setup (`tsconfig.json`, `typescript`, `@types/*`). | ✅ Fixed |
| A-6 | 🟠 High | API errors were swallowed: the UI read `data.result` even on error, so failures showed nothing. | ✅ Fixed |
| A-7 | 🟠 High | Public endpoint with no protection — anyone with the URL could spend the API key. | ✅ Fixed (optional access code + rate limit) |
| A-8 | 🟠 High | No input validation or size limits on the API. | ✅ Fixed |
| A-9 | 🟠 High | Drawing was lost on page refresh. | ✅ Fixed (autosave) |
| A-10 | 🟠 High | Excalidraw loaded fonts/code from the unpkg.com CDN at runtime. | ✅ Fixed (self-hosted) |
| A-11 | 🟡 Medium | AI output shown as raw text instead of formatted Markdown. | ✅ Fixed |
| A-12 | 🟡 Medium | Only text labels were sent to the AI; arrows/connections and which label belongs to which box were lost. | ✅ Fixed (structured scene summary) |
| A-13 | 🟡 Medium | No way to copy, download, close, regenerate or stop a result. | ✅ Fixed |
| A-14 | 🟡 Medium | Waited for the full answer (30–60 s) with no feedback. | ✅ Fixed (streaming) |
| A-15 | 🟡 Medium | No empty-canvas check. | ✅ Fixed |
| A-16 | 🟡 Medium | Not usable on phones; no keyboard/screen-reader support (no labels, no `aria-pressed`, no live status). | ✅ Fixed |
| A-17 | 🟡 Medium | No `.env.example`, no health check for Railway, no Node version pin. | ✅ Fixed |
| A-18 | 🟢 Low | No automated tests. | ✅ Fixed (24 unit tests) |
| A-19 | 🟢 Low | Only one AI vendor possible (hard-coded Anthropic). | ✅ Fixed (provider layer, NVIDIA ready) |

## 2. Functional requirements

Priority: **Must / Should / Could**. Status: ✅ done, 🔜 planned.

### Canvas
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-1 | The user shall be able to draw shapes, arrows, lines, text, freehand and images on an infinite canvas. | Must | ✅ |
| FR-2 | The system shall autosave the drawing in the browser and restore it after a refresh or tab close. | Must | ✅ |
| FR-3 | The user shall be able to export/import the drawing as a file (Excalidraw menu → Save / Open). | Should | ✅ |

### Generation
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-4 | The user shall choose one output type: Spec, Wireframe, Diagram or Story. | Must | ✅ |
| FR-5 | Spec output shall contain numbered, testable functional requirements (FR-1…) with priorities, plus non-functional requirements and open questions. | Must | ✅ |
| FR-6 | The system shall send the AI both an image of the sketch and a structured list of shapes, labels and connections (which box points to which). | Must | ✅ |
| FR-7 | The user shall be able to add optional free-text context (max 2,000 characters) that the AI uses. | Should | ✅ |
| FR-8 | The user shall be able to generate from only the selected shapes ("Selection only"); labels and frame contents are included automatically. | Should | ✅ |
| FR-9 | The result shall stream in as it is written and render as formatted Markdown (headings, tables, lists). | Must | ✅ |
| FR-10 | The user shall be able to stop a generation in progress and keep the partial result. | Should | ✅ |
| FR-11 | The user shall be able to copy the result, download it as `.md`, regenerate it, and close / reopen the panel. | Must | ✅ |
| FR-12 | The last result shall survive a page refresh. | Should | ✅ |
| FR-13 | `Ctrl/Cmd + Enter` shall start generation. | Could | ✅ |
| FR-14 | Generating on an empty canvas shall show a clear message instead of calling the AI. | Must | ✅ |

### Errors & feedback
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-15 | Every failure (no key, bad key, rate limit, network, oversized sketch, AI refusal, cut-off output) shall show a plain-language message. | Must | ✅ |
| FR-16 | The page shall warn on load if the server has no AI key configured. | Should | ✅ |

### Security & cost control
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-17 | When `ACCESS_CODE` is set, the API shall reject requests without the correct code; the UI shall ask for it once and remember it. | Must (public deploys) | ✅ |
| FR-18 | The API shall limit each visitor to `RATE_LIMIT_PER_MINUTE` requests per minute (default 10). | Must | ✅ |
| FR-19 | The API shall validate mode, image type/size (≤ ~5 MB), element count (≤ 5,000) and context length. | Must | ✅ |
| FR-20 | API keys shall live only in server environment variables and never be sent to the browser. | Must | ✅ |
| FR-21 | Per-user accounts / login and usage quotas. | Could | 🔜 |

### AI providers
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-22 | The AI vendor shall be selectable with one setting (`AI_PROVIDER=anthropic` or `nvidia`) without code changes. | Must | ✅ |
| FR-23 | Claude (default `claude-opus-5-5`) shall be supported, with model and effort configurable, and automatic server-side fallback if the model declines. | Must | ✅ |
| FR-24 | NVIDIA API Catalog / NIM vision models shall be supported via `NVIDIA_API_KEY` (default `meta/llama-3.2-90b-vision-instruct`). | Should | ✅ code ready, 🔜 needs a real key to verify |
| FR-25 | `/api/health` shall report provider, model and whether it is configured (never secrets) — used by Railway health checks. | Must | ✅ |

### Accessibility & devices
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-26 | All controls shall be keyboard reachable with visible focus and screen-reader labels; mode buttons expose `aria-pressed`. | Must | ✅ |
| FR-27 | Status changes (generating / ready / error) shall be announced to screen readers (e.g. NVDA) without reading the whole streamed text. | Should | ✅ |
| FR-28 | The layout shall work on phone widths with no horizontal scrolling (result panel stacks under the canvas). | Should | ✅ |

### Self-hosting on a Mac (Mac mini)
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-33 | The app shall install on a Mac by double-clicking one file, with no Terminal typing, no Homebrew and no admin password. | Must | ✅ |
| FR-34 | Setup questions (AI provider, API key, optional password) shall be asked in normal macOS pop-up windows; the API key is typed hidden. | Must | ✅ |
| FR-35 | The API key shall be stored in a settings file only the Mac user can read (permissions 600), outside the app folder. | Must | ✅ |
| FR-36 | The app shall start automatically at login, restart itself if it crashes, and keep the Mac awake while running. | Must | ✅ |
| FR-37 | The app shall be reachable from other devices on the same network at `http://<mac-name>.local:<port>`; the installer shall show and save this address. | Must | ✅ |
| FR-38 | The installer shall pick another port automatically if 3000 is busy. | Should | ✅ |
| FR-39 | Re-running the installer shall update the app and keep existing settings unless the user chooses to change them. | Must | ✅ |
| FR-40 | A one-click uninstaller shall remove the service, files, settings, logs and Desktop shortcut. | Should | ✅ |
| FR-41 | Copy-to-clipboard shall work when opened over plain `http://` on the local network. | Must | ✅ |
| FR-42 | HTTPS / access from outside the home network (e.g. via Tailscale). | Could | 🔜 |

### Not yet built (backlog ideas)
| ID | Requirement | Priority |
|----|-------------|----------|
| FR-29 | Real-time multi-user collaboration on one board. | Could |
| FR-30 | Saved boards / history in a database (not just the browser). | Could |
| FR-31 | Turn the AI result back into a cleaned-up diagram on the canvas. | Could |
| FR-32 | Export to Jira / Linear / Notion. | Could |

## 3. NVIDIA integration notes (for when you connect it)

- Endpoint used: `https://integrate.api.nvidia.com/v1/chat/completions` (OpenAI-compatible, streaming).
- The model **must be a vision model** (accepts images). Defaults to `meta/llama-3.2-90b-vision-instruct`; `meta/llama-3.2-11b-vision-instruct` is cheaper/faster.
- NVIDIA's hosted API only accepts small inline images (around 180 KB). The app automatically sends a smaller JPEG (max 1024 px) when NVIDIA is selected. Very large/busy boards may need "Selection only".
- Code lives in `lib/providers/nvidia.ts`. It has been tested against a mock server only — verify with your real key.
