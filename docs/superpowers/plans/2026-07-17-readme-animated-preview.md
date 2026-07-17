# README Animated Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate an optimized, reproducible 1280 × 720 gameplay GIF and display it beneath the README introduction.

**Architecture:** Add one development-only Node script that starts an isolated Vite server, records a deterministic eight-second Playwright sequence, and converts the WebM capture to a looping GIF through a two-pass FFmpeg palette workflow. Keep intermediate video and palette files under ignored `.tmp/`; commit only the generator, final GIF, and README reference.

**Tech Stack:** Node.js, Playwright, Vite, FFmpeg 8, Markdown

---

## File map

- `.gitignore`: exclude reproducible intermediate video and palette files under `.tmp/`.
- `scripts/generate-readme-preview.mjs`: own the deterministic browser recording, GIF encoding, size fallback, and final artifact checks.
- `docs/images/tetris-gameplay.gif`: generated looping README preview.
- `README.md`: display the GIF between the introduction and development instructions.

### Task 1: Add the deterministic preview generator

**Files:**
- Modify: `.gitignore`
- Create: `scripts/generate-readme-preview.mjs`

- [ ] **Step 1: Verify the generator does not exist**

Run:

```sh
node scripts/generate-readme-preview.mjs
```

Expected: FAIL with `MODULE_NOT_FOUND` for `scripts/generate-readme-preview.mjs`.

- [ ] **Step 2: Ignore generated intermediate files**

Append to `.gitignore`:

```gitignore
/.tmp/
```

- [ ] **Step 3: Implement the browser capture and GIF encoder**

Create `scripts/generate-readme-preview.mjs`:

```js
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, rm, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { chromium } from '@playwright/test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TEMP_DIR = path.join(ROOT, '.tmp', 'readme-preview');
const VIDEO_PATH = path.join(TEMP_DIR, 'tetris-gameplay.webm');
const PALETTE_PATH = path.join(TEMP_DIR, 'palette.png');
const OUTPUT_DIR = path.join(ROOT, 'docs', 'images');
const OUTPUT_PATH = path.join(OUTPUT_DIR, 'tetris-gameplay.gif');
const BASE_URL = 'http://127.0.0.1:4175';
const MAX_BYTES = 8 * 1024 * 1024;

function runFfmpeg(args) {
  const result = spawnSync('ffmpeg', args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || 'FFmpeg failed');
  }
}

async function waitForServer() {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(BASE_URL);
      if (response.ok) return;
    } catch {
      // Vite is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${BASE_URL}`);
}

async function pressWithDelay(page, key, delay = 110) {
  await page.keyboard.press(key);
  await page.waitForTimeout(delay);
}

async function captureVideo() {
  const viteBinary = path.join(
    ROOT,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'vite.cmd' : 'vite',
  );
  const server = spawn(
    viteBinary,
    ['--host', '127.0.0.1', '--port', '4175'],
    { cwd: ROOT, stdio: 'ignore' },
  );
  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
      reducedMotion: 'no-preference',
      recordVideo: {
        dir: TEMP_DIR,
        size: { width: 1280, height: 720 },
      },
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      Math.random = () => 0.5;
    });
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__TETRIS_TEST__));
    await page.waitForTimeout(650);

    for (let index = 0; index < 4; index += 1) {
      await pressWithDelay(page, 'ArrowLeft');
    }
    for (let index = 0; index < 7; index += 1) {
      await pressWithDelay(page, 'ArrowRight');
    }
    await pressWithDelay(page, 'ArrowUp', 400);
    await pressWithDelay(page, 'Space', 900);
    await page.waitForTimeout(1_000);
    await page.evaluate(() => {
      window.__TETRIS_TEST__?.playEffect([10, 11, 12, 13]);
    });
    await page.waitForTimeout(1_800);
    await page.waitForTimeout(2_000);

    const video = page.video();
    if (!video) throw new Error('Playwright video recording is unavailable');
    await page.close();
    await video.saveAs(VIDEO_PATH);
    await context.close();
  } finally {
    await browser?.close();
    server.kill('SIGTERM');
  }
}

function encodeGif(maxColors) {
  const commonFilter =
    `fps=15,scale=1280:720:flags=lanczos`;
  runFfmpeg([
    '-y', '-ss', '0.5', '-t', '8', '-i', VIDEO_PATH,
    '-vf', `${commonFilter},palettegen=max_colors=${maxColors}:stats_mode=diff`,
    PALETTE_PATH,
  ]);
  runFfmpeg([
    '-y', '-ss', '0.5', '-t', '8', '-i', VIDEO_PATH,
    '-i', PALETTE_PATH,
    '-lavfi',
    `${commonFilter}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
    '-loop', '0', OUTPUT_PATH,
  ]);
}

await rm(TEMP_DIR, { recursive: true, force: true });
await mkdir(TEMP_DIR, { recursive: true });
await mkdir(OUTPUT_DIR, { recursive: true });
await captureVideo();
encodeGif(96);
let output = await stat(OUTPUT_PATH);
if (output.size > MAX_BYTES) {
  encodeGif(64);
  output = await stat(OUTPUT_PATH);
}
if (output.size > MAX_BYTES) {
  throw new Error(`GIF exceeds 8 MB: ${output.size} bytes`);
}
console.log(`Created ${OUTPUT_PATH} (${output.size} bytes)`);
```

- [ ] **Step 4: Run the generator**

Run:

```sh
node scripts/generate-readme-preview.mjs
```

Expected: exits 0 and prints `Created .../docs/images/tetris-gameplay.gif` with a size below `8388608` bytes.

- [ ] **Step 5: Verify the intermediate artifacts stay ignored**

Run:

```sh
git status --short --ignored .tmp docs/images scripts .gitignore
```

Expected: `.tmp/` is shown with `!!`; `.gitignore`, the generator, and `docs/images/tetris-gameplay.gif` are the only non-ignored changes in these paths.

- [ ] **Step 6: Commit the generator and GIF**

```sh
git add .gitignore scripts/generate-readme-preview.mjs docs/images/tetris-gameplay.gif
git commit -m "docs: add animated gameplay preview"
```

### Task 2: Add the animation to README

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Add the relative GIF reference**

Insert after the introductory paragraph and before `## 开发`:

```markdown
![天工局 3D 螺旋俄罗斯方块动态演示](docs/images/tetris-gameplay.gif)
```

- [ ] **Step 2: Verify the README reference resolves**

Run:

```sh
node -e "const fs=require('node:fs');const text=fs.readFileSync('README.md','utf8');const match=text.match(/!\[[^\]]+\]\((docs\/images\/tetris-gameplay\.gif)\)/);if(!match||!fs.existsSync(match[1]))process.exit(1)"
```

Expected: exits 0 with no output.

- [ ] **Step 3: Verify GIF metadata and looping extension**

Run:

```sh
ffprobe -v error -select_streams v:0 \
  -show_entries stream=width,height,r_frame_rate:format=duration \
  -of json docs/images/tetris-gameplay.gif
grep -a -q "NETSCAPE2.0" docs/images/tetris-gameplay.gif
```

Expected: FFprobe reports `1280` × `720`, approximately eight seconds, and `15/1`; grep exits 0, confirming the looping application extension.

- [ ] **Step 4: Create and inspect a contact sheet**

Run:

```sh
ffmpeg -y -i docs/images/tetris-gameplay.gif \
  -vf "fps=1,scale=320:-1,tile=4x2" -frames:v 1 \
  .tmp/readme-preview/contact-sheet.png
```

Expected: the eight frames show the full HUD and cylinder without cropping, then movement/hard drop and a clearly visible jade dragon effect. Inspect `.tmp/readme-preview/contact-sheet.png` visually for blank startup frames, pointer artifacts, text overlap, or obvious loop discontinuity.

- [ ] **Step 5: Run repository verification**

Run:

```sh
npm test
npm run typecheck
npm run build
git diff --check
```

Expected: 310 unit tests pass, type checking exits 0, Vite builds, and Git reports no whitespace errors. The existing bundle-size warning remains non-blocking.

- [ ] **Step 6: Commit README integration**

```sh
git add README.md
git commit -m "docs: show animated gameplay in README"
```

### Task 3: Final GitHub rendering check

**Files:**
- Verify: `README.md`
- Verify: `docs/images/tetris-gameplay.gif`

- [ ] **Step 1: Confirm the working tree is clean**

Run:

```sh
git status --short --branch
```

Expected: no modified or untracked files; the branch is ahead only by the new documentation commits.

- [ ] **Step 2: Push only after approval**

Run after the user authorizes the remote update:

```sh
git push origin main
```

Expected: remote `main` advances to the README animation commit.

- [ ] **Step 3: Inspect the rendered repository README**

Open:

```text
https://github.com/liyi828328/Tetris
```

Expected: the GIF appears directly below the introduction, begins with a clear full-interface frame, loops automatically, and does not require an external host.
