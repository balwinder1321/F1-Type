import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';

const SAMPLE_RATE = 44100;
const DURATION_SEC = 30.0;
const TOTAL_SAMPLES = Math.floor(SAMPLE_RATE * DURATION_SEC);

function clamp(v) {
  return Math.max(-1, Math.min(1, v));
}

function writeWav(filePath, left, right) {
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = left.length * numChannels * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * numChannels * bytesPerSample, 28);
  buffer.writeUInt16LE(numChannels * bytesPerSample, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < left.length; i++) {
    const l = Math.round(clamp(left[i]) * 32767);
    const r = Math.round(clamp(right[i]) * 32767);
    buffer.writeInt16LE(l, offset);
    buffer.writeInt16LE(r, offset + 2);
    offset += 4;
  }

  fs.writeFileSync(filePath, buffer);
}

export function buildSynchronizedAudio(outDir, clientAudioDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const bedPath = path.join(outDir, 'soundtrack-bed.wav');
  const finalAudioPath = path.join(outDir, 'final-audio.wav');

  const left = new Float32Array(TOTAL_SAMPLES);
  const right = new Float32Array(TOTAL_SAMPLES);

  // Deterministic PRNG for crowd noise, tire screech, and fireworks
  let seed = 424242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  let lpCrowd = 0;
  let lpTire = 0;
  const startLightTimes = [10.6, 11.32, 12.04, 12.76, 13.48];
  const fireworkTimes = [24.9, 26.0, 27.3, 28.4];

  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const t = i / SAMPLE_RATE;
    let l = 0;
    let r = 0;

    // 1. Cinematic Motorsport Synth Sub-Bass & Pad (0..30s)
    const rootFreq = t < 10 ? 55 : t < 14.5 ? 61.74 : t < 24.5 ? 65.41 : 73.42; // A1 -> B1 -> C2 -> D2
    const padEnv = Math.min(1, t / 1.5) * (t > 28.5 ? Math.max(0, (30 - t) / 1.5) : 1);
    const pulse = 0.65 + 0.35 * Math.sin(2 * Math.PI * 2.0 * t);
    const sub =
      Math.sin(2 * Math.PI * rootFreq * t) * 0.14 +
      Math.sin(2 * Math.PI * rootFreq * 2 * t) * 0.06 +
      Math.sin(2 * Math.PI * (rootFreq * 1.5) * t) * 0.04;
    l += sub * padEnv * pulse;
    r += sub * padEnv * pulse;

    // Victory triumphant brass-like harmonic swell (24.5..29.5s)
    if (t >= 24.5) {
      const vt = t - 24.5;
      const vEnv = Math.min(1, vt / 0.8) * Math.max(0, 1 - vt / 5.5);
      const chord =
        (Math.sin(2 * Math.PI * 293.66 * t) +
          Math.sin(2 * Math.PI * 369.99 * t) +
          Math.sin(2 * Math.PI * 440.0 * t)) *
        0.045 *
        vEnv;
      l += chord;
      r += chord;
    }

    // 2. Engine Startup Idle & Twin Revs (7.2..10.0s)
    if (t >= 7.2 && t < 10.2) {
      const rEnv = Math.min(1, (t - 7.2) / 0.4) * Math.max(0, 1 - (t - 9.6) / 0.6);
      const p1 = Math.exp(-Math.pow((t - 7.85) * 4.0, 2));
      const p2 = Math.exp(-Math.pow((t - 8.85) * 3.6, 2));
      const f = 92 + (p1 + p2) * 165;
      const eng =
        (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2 * t)) *
        0.16 *
        rEnv;
      l += eng;
      r += eng;
    }

    // 3. 5 Sequential Starting-Light Beeps (10.6..14.0s) + Lights-Out Launch Tone (14.5s)
    for (const st of startLightTimes) {
      if (t >= st && t < st + 0.18) {
        const dt = t - st;
        const env = Math.exp(-dt * 16);
        const tone = Math.sin(2 * Math.PI * 660 * dt) * 0.22 * env;
        l += tone;
        r += tone;
      }
    }
    if (t >= 14.5 && t < 15.1) {
      const dt = t - 14.5;
      const env = Math.exp(-dt * 5.5);
      const goTone = Math.sin(2 * Math.PI * 1046.5 * dt) * 0.25 * env;
      l += goTone;
      r += goTone;
    }

    // 4. Launch Wheelspin Tire Screech (14.5..16.0s)
    const noise = rand() * 2 - 1;
    if (t >= 14.5 && t < 16.2) {
      const dt = t - 14.5;
      const env = Math.sin(Math.min(1, dt / 0.2) * (Math.PI / 2)) * Math.exp(-dt * 1.9);
      lpTire = lpTire * 0.72 + noise * 0.28;
      const screech = Math.sin(2 * Math.PI * (920 + dt * 180) * t) * 0.08 + lpTire * 0.16;
      l += screech * env;
      r += screech * env;
    }

    // 5. Racing Ambience & Stadium Crowd Roar (14.5..30.0s, swelling in Scene 4)
    if (t >= 14.5) {
      const crowdGain = t >= 24.2 ? 0.22 * Math.min(1, (t - 24.2) / 1.2) : 0.06;
      lpCrowd = lpCrowd * 0.92 + noise * 0.08;
      l += lpCrowd * crowdGain;
      r += (lpCrowd * 0.9 + noise * 0.02) * crowdGain;
    }

    // 6. Scene 4 Fireworks Booms & Sparkle Crackles
    for (let fIdx = 0; fIdx < fireworkTimes.length; fIdx++) {
      const ft = fireworkTimes[fIdx];
      if (t >= ft && t < ft + 1.4) {
        const dt = t - ft;
        const boom = Math.sin(2 * Math.PI * (95 - dt * 40) * dt) * Math.exp(-dt * 7) * 0.28;
        const crackle = dt > 0.08 ? noise * Math.exp(-dt * 4.5) * 0.12 : 0;
        const pan = fIdx % 2 === 0 ? 0.75 : 0.25;
        l += (boom + crackle) * (1 - pan * 0.4);
        r += (boom + crackle) * (0.6 + pan * 0.4);
      }
    }

    left[i] = l;
    right[i] = r;
  }

  writeWav(bedPath, left, right);

  const engineMp3 = path.join(clientAudioDir, 'engine-rev.mp3');
  const chimeMp3 = path.join(clientAudioDir, 'race-start-chime.mp3');

  if (fs.existsSync(engineMp3) && fs.existsSync(chimeMp3) && ffmpegPath) {
    // Layer user's real Formula engine rev & start chime onto the synthesized bed
    execFileSync(
      ffmpegPath,
      [
        '-y',
        '-i', bedPath,
        '-i', chimeMp3,
        '-i', engineMp3,
        '-i', engineMp3,
        '-filter_complex',
        [
          '[1:a]adelay=200|200,volume=0.55[chime_open]',
          '[2:a]atrim=0:3.2,asetpts=PTS-STARTPTS,adelay=7200|7200,volume=0.65[eng_rev]',
          '[3:a]atrim=0:10.0,asetpts=PTS-STARTPTS,atempo=0.85,adelay=14450|14450,afade=t=out:st=8.2:d=1.8,volume=0.82[eng_race]',
          '[0:a][chime_open][eng_rev][eng_race]amix=inputs=4:duration=first:normalize=0,alimiter=limit=0.95[out]'
        ].join(';'),
        '-map', '[out]',
        '-t', String(DURATION_SEC),
        '-ar', String(SAMPLE_RATE),
        '-ac', '2',
        finalAudioPath
      ],
      { stdio: 'pipe' }
    );
  } else {
    fs.copyFileSync(bedPath, finalAudioPath);
  }

  return finalAudioPath;
}
