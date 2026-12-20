import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import ffmpegPath from 'ffmpeg-static';
import { buildSynchronizedAudio } from './buildAudio.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(rootDir, '..');

const outDir = path.join(rootDir, 'output');
const assetsDir = path.join(rootDir, 'assets');
const previewsDir = path.join(outDir, 'previews');
const clientVideoDir = path.join(repoRoot, 'client', 'public', 'videos');
const clientAudioDir = path.join(repoRoot, 'client', 'public', 'audio');

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(previewsDir, { recursive: true });
fs.mkdirSync(clientVideoDir, { recursive: true });

const FPS = 24;
const DURATION_SEC = 30;
const TOTAL_FRAMES = FPS * DURATION_SEC; // 720 frames at 1920x1080 (24 FPS)
const PREVIEWS_ONLY = process.argv.includes('--previews-only');

function findChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  ].filter(Boolean);

  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  throw new Error('Could not find Google Chrome or Edge executable for WebGL rendering.');
}

async function run() {
  if (!ffmpegPath) throw new Error('ffmpeg-static binary missing');

  console.log('[1/4] Synthesizing synchronized 30-second Formula audio...');
  const audioWavPath = buildSynchronizedAudio(outDir, clientAudioDir);

  console.log('[2/4] Starting programmatic Vite 3D cinematic server...');
  const viteServer = await createServer({
    root: rootDir,
    server: { port: 5179, strictPort: true }
  });
  await viteServer.listen();

  const url = 'http://localhost:5179/?render=1';
  let browser;

  try {
    const chromeExe = findChromePath();
    console.log(`[3/4] Launching headless WebGL renderer (${chromeExe})...`);

    browser = await chromium.launch({
      executablePath: chromeExe,
      headless: true,
      args: [
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--use-gl=angle',
        '--use-angle=d3d11',
        '--no-sandbox'
      ]
    });

    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__CINEMATIC_API__?.ready));

    // Export original 3D Hero Formula Car GLB asset
    console.log('      Exporting hero-formula-car.glb...');
    const glbB64 = await page.evaluate(() => window.__CINEMATIC_API__.exportHeroCarGlbBase64());
    fs.writeFileSync(path.join(assetsDir, 'hero-formula-car.glb'), Buffer.from(glbB64, 'base64'));

    // Capture key preview stills from each scene for visual verification
    const previewChecks = [
      { name: 'scene1-showcase.jpg', t: 5.8 },
      { name: 'scene2-grid.jpg', t: 13.6 },
      { name: 'scene3-racing.jpg', t: 19.8 },
      { name: 'scene4-victory.jpg', t: 28.0 }
    ];
    for (const check of previewChecks) {
      const dataUrl = await page.evaluate((t) => window.__CINEMATIC_API__.captureFrameDataUrl(t), check.t);
      const b64 = dataUrl.split(',')[1];
      fs.writeFileSync(path.join(previewsDir, check.name), Buffer.from(b64, 'base64'));
    }

    fs.copyFileSync(
      path.join(previewsDir, 'scene1-showcase.jpg'),
      path.join(clientVideoDir, 'formula-typing-poster.jpg')
    );

    if (PREVIEWS_ONLY) {
      console.log('✅ Preview frames and hero-formula-car.glb saved cleanly!');
      return;
    }

    console.log(`[4/4] Rendering ${TOTAL_FRAMES} frames (1920x1080 @ ${FPS} FPS)...`);
    const outputMp4 = path.join(outDir, 'formula-typing-3d-cinematic.mp4');
    const dashboardMp4 = path.join(clientVideoDir, 'formula-typing-intro.mp4');

    const ffmpeg = spawn(
      ffmpegPath,
      [
        '-y',
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-r', String(FPS),
        '-i', 'pipe:0',
        '-i', audioWavPath,
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-preset', 'medium',
        '-crf', '20',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-shortest',
        '-movflags', '+faststart',
        outputMp4
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] }
    );

    const ffmpegDone = new Promise((resolve, reject) => {
      ffmpeg.on('exit', (code) => {
        if (code === 0) resolve(undefined);
        else reject(new Error(`FFmpeg exited with code ${code}`));
      });
      ffmpeg.on('error', reject);
    });

    for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
      const tSec = frame / FPS;
      await page.evaluate((t) => window.__CINEMATIC_API__.renderAtTime(t), tSec);
      const jpgBuffer = await page.screenshot({ type: 'jpeg', quality: 90 });

      if (!ffmpeg.stdin.write(jpgBuffer)) {
        await new Promise((r) => ffmpeg.stdin.once('drain', r));
      }

      if (frame % 72 === 0 || frame === TOTAL_FRAMES - 1) {
        const pct = Math.round(((frame + 1) / TOTAL_FRAMES) * 100);
        console.log(`      Frame ${frame + 1}/${TOTAL_FRAMES} (${pct}%) [t=${tSec.toFixed(2)}s]`);
      }
    }

    ffmpeg.stdin.end();
    await ffmpegDone;

    fs.copyFileSync(outputMp4, dashboardMp4);
    const stats = fs.statSync(dashboardMp4);
    console.log(
      `✅ Render complete! Saved ${(stats.size / (1024 * 1024)).toFixed(2)} MB MP4 to:\n` +
        `   - ${outputMp4}\n` +
        `   - ${dashboardMp4}`
    );
  } finally {
    if (browser) await browser.close();
    await viteServer.close();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Render failed:', err);
    process.exit(1);
  });
