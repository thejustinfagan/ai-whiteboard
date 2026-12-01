# AI Whiteboard

Draw on a whiteboard → AI reads your sketch → get a **functional spec**, **wireframe notes**, **architecture docs** or **user stories**.

Built with Next.js 14, Excalidraw, and Claude (default) or NVIDIA AI models.

📋 Full requirements list and audit: [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md)

---

## What it does

1. Draw boxes, arrows and text on the canvas.
2. Pick an output: **Spec**, **Wireframe**, **Diagram** or **Story**.
3. (Optional) type extra context, e.g. _"mobile app for nurses, must work offline"_.
4. Click **Generate** (or press `Ctrl + Enter`). The answer streams in on the right.
5. **Copy** it or **Download .md**.

Extras: your drawing autosaves, "Selection only" sends just the shapes you selected, **Stop** cancels, and it works on phones and with screen readers.

---

## Run it on your computer (step by step)

You need **Node.js 20 or newer**. Check by opening a terminal and typing `node -v`. If it says `v20` or higher you're good. If not, install the "LTS" version from https://nodejs.org.

**Step 1.** Open a terminal in this project folder.

**Step 2.** Install everything:

```bash
npm install
```

**Step 3.** Create your settings file by copying the example:

```bash
cp .env.example .env.local
```

**Step 4.** Get an Anthropic API key:
1. Go to https://console.anthropic.com
2. Click **API Keys** → **Create Key**
3. Copy the key (it starts with `sk-ant-`)

**Step 5.** Open the file `.env.local` in any text editor. Find the line `ANTHROPIC_API_KEY=` and paste your key right after the `=` (no spaces, no quotes). Save the file.

**Step 6.** Start the app:

```bash
npm run dev
```

**Step 7.** Open http://localhost:3000 in your browser. Draw something and click **Generate**.

> If you see a yellow "AI is not set up yet" message, your key is missing — redo Step 5, then stop the app (`Ctrl + C`) and run Step 6 again.

---

## Put it on the internet with Railway (step by step)

**Step 1.** Go to https://railway.app and sign in with GitHub.

**Step 2.** Click **New Project** → **Deploy from GitHub repo** → pick `ai-whiteboard`.

**Step 3.** Click your new service → **Variables** tab → **New Variable**. Add these one at a time:

| Name | Value |
|------|-------|
| `ANTHROPIC_API_KEY` | your `sk-ant-...` key |
| `ACCESS_CODE` | any password you make up (people need this to use the AI) |

**Step 4.** Railway redeploys automatically. Click **Settings** → **Networking** → **Generate Domain** to get your public link.

**Step 5.** Open the link. Type your access code in the yellow box once and click **Unlock**.

> ⚠️ Always set `ACCESS_CODE` on a public site. Without it, anyone who finds the link can use up your API credit.

---

## Switch to NVIDIA (optional — when you're ready)

The NVIDIA connection is already built in. You only change settings, no code.

**Step 1.** Go to https://build.nvidia.com and sign in (free NVIDIA Developer Program account).

**Step 2.** Open a vision model, e.g. search **"llama-3.2-90b-vision-instruct"**.

**Step 3.** Click **Get API Key** → **Generate Key**. Copy it (it starts with `nvapi-`).

**Step 4.** In `.env.local` (or Railway → Variables) set:

```
AI_PROVIDER=nvidia
NVIDIA_API_KEY=nvapi-paste-your-key-here
```

**Step 5.** Restart the app (`Ctrl + C`, then `npm run dev`). On Railway it restarts by itself.

**Step 6.** Check it worked: open http://localhost:3000/api/health — it should say `"provider":"nvidia"` and `"configured":true`.

To go back to Claude, change `AI_PROVIDER=anthropic` and restart.

> Note: NVIDIA's free hosted API only accepts small images. The app shrinks the sketch for you, but for a huge board, select part of it and tick **Selection only**.

---

## All settings

| Setting | Required? | What it does |
|---------|-----------|--------------|
| `AI_PROVIDER` | No | `anthropic` (default) or `nvidia` |
| `ANTHROPIC_API_KEY` | Yes, for Claude | Your Claude key |
| `ANTHROPIC_MODEL` | No | Default `claude-opus-5-5`. Use `claude-sonnet-5-5` for a cheaper option |
| `AI_EFFORT` | No | How hard Claude thinks: `low`, `medium` (default), `high` |
| `NVIDIA_API_KEY` | Yes, for NVIDIA | Your NVIDIA key |
| `NVIDIA_MODEL` | No | Default `meta/llama-3.2-90b-vision-instruct` |
| `NVIDIA_BASE_URL` | No | Only change for a self-hosted NVIDIA NIM server |
| `ACCESS_CODE` | Recommended online | Password required to use the AI |
| `RATE_LIMIT_PER_MINUTE` | No | Max AI requests per visitor per minute (default 10, `0` = off) |

---

## For developers

```bash
npm run dev        # local dev server
npm test           # unit tests
npm run typecheck  # TypeScript check
npm run build      # production build
```

Project layout:

```
app/page.tsx                 UI (canvas, controls, streaming)
components/ResultPanel.tsx   Markdown result panel
app/api/generate/route.ts    AI endpoint (auth, rate limit, validation, streaming)
app/api/health/route.ts      Health check / provider info
lib/scene.ts                 Turns the drawing into "Box A → Box B" text for the AI
lib/prompts.ts               Prompts for each output type
lib/providers/               anthropic.ts, nvidia.ts — add new AI vendors here
tests/                       Unit tests
```
