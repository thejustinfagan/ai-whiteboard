// Copies Excalidraw's fonts and lazy-loaded code into /public so the app
// does not depend on the unpkg.com CDN at runtime. Runs automatically on
// `npm install` and before `npm run build`.
import { cpSync, existsSync, rmSync } from 'node:fs';

const src = 'node_modules/@excalidraw/excalidraw/dist/excalidraw-assets';
const dest = 'public/excalidraw-assets';

if (!existsSync(src)) {
  console.warn(`[excalidraw-assets] ${src} not found, skipping.`);
  process.exit(0);
}
rmSync(dest, { recursive: true, force: true });
cpSync(src, dest, { recursive: true });
console.log(`[excalidraw-assets] copied to ${dest}`);
