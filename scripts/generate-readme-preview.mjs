import { spawnSync } from 'node:child_process';
import { mkdir, rm, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { chromium } from '@playwright/test';
import { createServer } from 'vite';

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

async function pressWithDelay(page, key, delay = 110) {
  await page.keyboard.press(key);
  await page.waitForTimeout(delay);
}

async function captureVideo() {
  const server = await createServer({
    root: ROOT,
    logLevel: 'silent',
    server: {
      host: '127.0.0.1',
      port: 4175,
      strictPort: true,
    },
  });
  let browser;
  try {
    await server.listen();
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
    try {
      await browser?.close();
    } finally {
      await server.close();
    }
  }
}

function encodeGif(maxColors, dither) {
  const commonFilter =
    'fps=15,scale=1280:720:flags=lanczos';
  runFfmpeg([
    '-y', '-ss', '0.5', '-t', '8', '-i', VIDEO_PATH,
    '-vf', `${commonFilter},palettegen=max_colors=${maxColors}:stats_mode=diff`,
    PALETTE_PATH,
  ]);
  runFfmpeg([
    '-y', '-ss', '0.5', '-t', '8', '-i', VIDEO_PATH,
    '-i', PALETTE_PATH,
    '-lavfi',
    `${commonFilter}[x];[x][1:v]paletteuse=${dither}:diff_mode=rectangle`,
    '-loop', '0', OUTPUT_PATH,
  ]);
}

await rm(TEMP_DIR, { recursive: true, force: true });
await mkdir(TEMP_DIR, { recursive: true });
await mkdir(OUTPUT_DIR, { recursive: true });
await captureVideo();
encodeGif(96, 'dither=bayer:bayer_scale=4');
let output = await stat(OUTPUT_PATH);
const fallbackMaxColors = [42, 40, 32];
for (const maxColors of fallbackMaxColors) {
  if (output.size <= MAX_BYTES) break;
  encodeGif(maxColors, 'dither=none');
  output = await stat(OUTPUT_PATH);
}
if (output.size > MAX_BYTES) {
  throw new Error(`GIF exceeds 8 MB: ${output.size} bytes`);
}
console.log(`Created ${OUTPUT_PATH} (${output.size} bytes)`);
