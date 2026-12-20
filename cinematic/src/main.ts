import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { CinematicDirector } from './CinematicDirector.js';

const params = new URLSearchParams(window.location.search);
const isRenderMode = params.get('render') === '1';

const hud = document.getElementById('hud')!;
if (isRenderMode) {
  hud.classList.add('hidden');
}

const width = isRenderMode ? 1920 : window.innerWidth;
const height = isRenderMode ? 1080 : window.innerHeight;

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: isRenderMode
});
renderer.setSize(width, height, false);
renderer.setPixelRatio(isRenderMode ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
document.body.appendChild(renderer.domElement);

const director = new CinematicDirector(renderer);
director.camera.aspect = width / height;
director.camera.updateProjectionMatrix();

// Post-processing: HDR Render + Subtle Bloom for Lights/Fireworks + ACES Output
const composer = new EffectComposer(renderer);
composer.setSize(width, height);
const renderPass = new RenderPass(director.scene, director.camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(width, height),
  0.18, // subtle cinematic glow on starting lights, rain LED & fireworks only
  0.35,
  0.96
);
composer.addPass(bloomPass);

const outputPass = new OutputPass();
composer.addPass(outputPass);

function renderAtTime(tSec: number): void {
  director.setTime(tSec);
  composer.render();
}

// Expose deterministic frame & GLB export API for headless render pipeline
declare global {
  interface Window {
    __CINEMATIC_API__: {
      ready: boolean;
      renderAtTime: (tSec: number) => void;
      captureFrameDataUrl: (tSec: number) => string;
      exportHeroCarGlbBase64: () => Promise<string>;
    };
  }
}

window.__CINEMATIC_API__ = {
  ready: true,
  renderAtTime,
  captureFrameDataUrl(tSec: number) {
    renderAtTime(tSec);
    return renderer.domElement.toDataURL('image/jpeg', 0.94);
  },
  async exportHeroCarGlbBase64(): Promise<string> {
    director.setTime(0);
    const exporter = new GLTFExporter();
    const glbBuffer = await exporter.parseAsync(director.heroCar.root, { binary: true });
    const bytes = new Uint8Array(glbBuffer as ArrayBuffer);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
};

// Interactive preview loop when not in deterministic headless render mode
if (!isRenderMode) {
  let playing = true;
  let simTime = 0;
  let lastNow = performance.now();

  const playBtn = document.getElementById('playBtn') as HTMLButtonElement;
  const scrubber = document.getElementById('scrubber') as HTMLInputElement;
  const timeLabel = document.getElementById('timeLabel') as HTMLSpanElement;

  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.textContent = playing ? 'Pause' : 'Play';
    lastNow = performance.now();
  });

  scrubber.addEventListener('input', () => {
    simTime = Number(scrubber.value);
    renderAtTime(simTime);
    timeLabel.textContent = `${simTime.toFixed(2)}s / 30.00s`;
  });

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    director.camera.aspect = w / h;
    director.camera.updateProjectionMatrix();
  });

  const tick = (now: number) => {
    const dt = Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;
    if (playing) {
      simTime = (simTime + dt) % 30.0;
      scrubber.value = simTime.toFixed(3);
      timeLabel.textContent = `${simTime.toFixed(2)}s / 30.00s`;
    }
    renderAtTime(simTime);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
} else {
  renderAtTime(0);
}
