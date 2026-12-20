import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  buildFormulaCar,
  HERO_CAR_LIVERY,
  RIVAL_LIVERIES,
  type FormulaCarInstance
} from './models/FormulaCar.js';
import { buildGrandPrixCircuit, type GrandPrixCircuitHandle } from './scene/GrandPrixCircuit.js';

interface RacerTrackProfile {
  car: FormulaCarInstance;
  gridSlot: number;       // 0..10
  startDist: number;
  startLat: number;
  finishTimeOffset: number; // 0 for Hero, >0 for rivals
  baseLat: number;
  prevDist: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: THREE.Color;
  rotSpeed: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class CinematicDirector {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly circuit: GrandPrixCircuitHandle;
  public readonly heroCar: FormulaCarInstance;
  public readonly rivalCars: FormulaCarInstance[] = [];
  private readonly racers: RacerTrackProfile[] = [];

  private sunLight: THREE.DirectionalLight;
  private confettiMesh: THREE.InstancedMesh;
  private confettiParticles: Particle[] = [];
  private fireworkPoints: THREE.Points;
  private fireworkPositions: Float32Array;
  private fireworkColors: Float32Array;
  private smokePoints: THREE.Points;
  private smokePositions: Float32Array;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private camPosSmooth = new THREE.Vector3();
  private camLookSmooth = new THREE.Vector3();
  private camInitialized = false;
  private lastCameraSegment = -1;

  private readonly totalDuration = 30.0;

  constructor(renderer: THREE.WebGLRenderer) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#130E18');
    this.scene.fog = new THREE.FogExp2('#1C1520', 0.0022);

    this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 1200);

    // Procedural HDRI Environment Lighting for realistic PBR clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.85;
    roomEnv.dispose();
    pmrem.dispose();

    // Golden-Hour Sky Gradient Dome
    const skyGeo = new THREE.SphereGeometry(520, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#090D18') },
        midColor: { value: new THREE.Color('#2B1D2E') },
        horizonColor: { value: new THREE.Color('#D96B27') }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.22, max(h, 0.0)));
          col = mix(col, topColor, smoothstep(0.22, 0.72, max(h, 0.0)));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Golden-Hour Key Sun Light + High-Res Shadows
    const hemi = new THREE.HemisphereLight('#FFD8A8', '#1E293B', 0.55);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight('#FFBE76', 3.2);
    this.sunLight.position.set(-75, 42, 65);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 140;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.scene.add(this.sunLight);

    // Cool Rim Light for metallic edge definition
    const rimLight = new THREE.DirectionalLight('#60A5FA', 1.15);
    rimLight.position.set(60, 28, -90);
    this.scene.add(rimLight);

    // Build 3D Circuit
    this.circuit = buildGrandPrixCircuit();
    this.scene.add(this.circuit.group);

    // Build 11 Cars: Hero Car in Grid Slot P6 (index 5) + 10 Competing Cars
    this.heroCar = buildFormulaCar(HERO_CAR_LIVERY);
    this.scene.add(this.heroCar.root);

    let rivalIdx = 0;
    for (let slot = 0; slot < 11; slot++) {
      const isHeroSlot = slot === 5;
      const car = isHeroSlot ? this.heroCar : buildFormulaCar(RIVAL_LIVERIES[rivalIdx++]);
      if (!isHeroSlot) {
        this.rivalCars.push(car);
        this.scene.add(car.root);
      }

      const row = Math.floor(slot / 2);
      const col = slot % 2 === 0 ? -2.8 : 2.8;
      const startDist = this.circuit.finishDistance - 8 - row * 8.5 - (slot % 2 === 1 ? 3.2 : 0);

      // Strict staggered finish offsets so no two cars in the same lane ever overlap
      const finishTimeOffset = isHeroSlot
        ? 0
        : 0.42 + (slot < 5 ? slot * 0.28 : (slot - 1) * 0.28);

      this.racers.push({
        car,
        gridSlot: slot,
        startDist,
        startLat: col,
        finishTimeOffset,
        baseLat: col,
        prevDist: startDist
      });
    }

    // Scene 4 Confetti InstancedMesh (centered over Victory Stadium zone at z ~ +40m)
    const victoryCenter = this.circuit.getPoseAtDistance(this.circuit.finishDistance + 40, 0).position;
    const confCount = 500;
    const confGeo = new THREE.PlaneGeometry(0.2, 0.11);
    const confMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.confettiMesh = new THREE.InstancedMesh(confGeo, confMat, confCount);
    this.confettiMesh.visible = false;
    const palette = ['#E10600', '#A3E84F', '#7390D3', '#FACC15', '#FFFFFF'];
    for (let i = 0; i < confCount; i++) {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((i * 7919) % 1000) / 1000;
      const r3 = ((i * 3571) % 1000) / 1000;
      this.confettiParticles.push({
        x: victoryCenter.x + (r1 - 0.5) * 18,
        y: 8 + r2 * 14,
        z: victoryCenter.z + (r3 - 0.5) * 22,
        vx: (r2 - 0.5) * 1.8,
        vy: -(2.2 + r1 * 2.5),
        vz: (r3 - 0.5) * 1.8,
        color: new THREE.Color(palette[i % palette.length]),
        rotSpeed: (r1 - 0.5) * 12
      });
      this.confettiMesh.setColorAt(i, this.confettiParticles[i].color);
    }
    if (this.confettiMesh.instanceColor) this.confettiMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.confettiMesh);

    // Scene 4 Sky Fireworks Points
    const fwCount = 360;
    this.fireworkPositions = new Float32Array(fwCount * 3);
    this.fireworkColors = new Float32Array(fwCount * 3);
    const fwGeo = new THREE.BufferGeometry();
    fwGeo.setAttribute('position', new THREE.BufferAttribute(this.fireworkPositions, 3));
    fwGeo.setAttribute('color', new THREE.BufferAttribute(this.fireworkColors, 3));
    this.fireworkPoints = new THREE.Points(
      fwGeo,
      new THREE.PointsMaterial({
        size: 0.75,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.fireworkPoints.visible = false;
    this.scene.add(this.fireworkPoints);

    // Scene 2 Launch Tire Smoke Points
    const smokeCount = 120;
    this.smokePositions = new Float32Array(smokeCount * 3);
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(this.smokePositions, 3));
    this.smokePoints = new THREE.Points(
      smokeGeo,
      new THREE.PointsMaterial({
        color: '#CBD5E1',
        size: 1.4,
        transparent: true,
        opacity: 0.28,
        depthWrite: false
      })
    );
    this.smokePoints.visible = false;
    this.scene.add(this.smokePoints);
  }

  /**
   * Deterministic simulation update for any exact timestamp tSec in [0, 30].
   */
  public setTime(tSec: number): void {
    const t = Math.max(0, Math.min(this.totalDuration, tSec));
    const finishTargetDist = this.circuit.finishDistance + this.circuit.trackLength; // 1 full lap back to gantry

    // 1. Update Start Lights (Scene 2: 10.8s..14.5s)
    if (t < 10.6 || t >= 14.5) {
      this.circuit.setStartLights(0);
    } else {
      const lit = Math.min(5, Math.floor((t - 10.6) / 0.72) + 1);
      this.circuit.setStartLights(lit);
    }

    // Checkered flag & crowd cheering in Scene 4
    this.circuit.setCheckeredFlagWave(t, t >= 23.6);
    const crowdExcitement = t >= 24.0 ? smoothstep(24.0, 26.0, t) : t >= 14.5 ? 0.35 : 0.1;
    this.circuit.setCrowdCheering(t, crowdExcitement);
    this.circuit.setStadiumFloodlights(t >= 24.0 ? smoothstep(24.0, 26.2, t) : 0.15);

    // 2. Position & Animate All 11 Cars deterministically
    const launchStart = 14.5;
    const heroFinishTime = 24.5;
    const heroStopDist = finishTargetDist + 40; // Victory area ~40m past finish line

    for (const r of this.racers) {
      const isHero = r.car === this.heroCar;
      r.car.root.visible = t >= 10.0 || isHero;
      let dist = r.startDist;
      let lat = r.startLat;
      let speed = 0;
      let exhaust = 0;
      let rainLight = 0.2;

      if (t < 10.0 && isHero) {
        // Scene 1: Hero Car stationary in showcase spotlight on asphalt
        dist = r.startDist;
        lat = 0;
        if (t >= 7.2) {
          const revPhase = smoothstep(7.2, 7.6, t);
          rainLight = 0.2 + revPhase * (3.2 + 1.5 * Math.sin(t * 22));
          // Engine rev pulses at 7.8s and 8.8s
          const pulse1 = Math.exp(-Math.pow((t - 7.85) * 4.2, 2));
          const pulse2 = Math.exp(-Math.pow((t - 8.85) * 3.8, 2));
          exhaust = (pulse1 + pulse2) * 0.95;
          const vib = Math.sin(t * 95) * 0.004 * (0.4 + exhaust);
          r.car.setSuspension(vib * 0.8, vib * 0.5, vib);
        } else {
          r.car.setSuspension(0, 0, 0);
        }
      } else if (t < launchStart) {
        // Scene 2: All 11 cars staged in grid boxes waiting for lights out
        dist = r.startDist;
        lat = r.startLat;
        const revBuild = smoothstep(11.0, 14.4, t);
        rainLight = 0.2 + revBuild * (2.6 + 1.4 * Math.sin(t * 24));
        exhaust = revBuild * (0.25 + 0.2 * Math.sin(t * 48));
        const vib = Math.sin(t * 110 + r.gridSlot) * 0.0045 * revBuild;
        r.car.setSuspension(-0.006 * revBuild + vib, 0, vib);
      } else {
        // Scene 3 & 4: Racing around the 760m Grand Prix circuit & Victory Stop
        const raceElapsed = t - launchStart;
        const finishAt = heroFinishTime + r.finishTimeOffset;
        const totalRaceWindow = finishAt - launchStart;

        if (t <= finishAt) {
          // Smooth S-curve acceleration + overtaking surge for Hero Car
          const u = Math.max(0, Math.min(1, raceElapsed / totalRaceWindow));
          // Power curve gives explosive initial launch & realistic top speed
          const progress = isHero
            ? Math.pow(u, 1.18) * 0.45 + u * 0.55
            : Math.pow(u, 0.94) * 0.5 + u * 0.5;

          const totalLapSpan = finishTargetDist - r.startDist;
          dist = r.startDist + totalLapSpan * progress;
          speed = (totalLapSpan / totalRaceWindow) * (0.65 + 0.65 * Math.min(1, raceElapsed / 2.2));
          exhaust = raceElapsed < 1.5 ? 0.9 : isHero && t > 18.0 && t < 23.8 ? 0.85 : 0.22;
          rainLight = 0.4;

          // Clean non-overlapping overtaking corridor for Hero down center between left/right packs
          if (isHero) {
            const weave1 = smoothstep(15.0, 17.5, t);
            const weave2 = smoothstep(18.0, 20.8, t);
            const weave3 = smoothstep(21.4, 23.8, t);
            lat = lerp(r.startLat, -1.35, weave1);
            lat = lerp(lat, 1.35, weave2);
            lat = lerp(lat, 0.0, weave3);
          } else {
            // Left pack (-4.2m) & Right pack (+4.2m) leave a clean center corridor
            const lane = r.gridSlot % 2 === 0 ? -4.2 : 4.2;
            lat = lerp(r.startLat, lane, smoothstep(14.8, 17.2, t));
          }
        } else {
          // Post-finish deceleration into victory / run-off straight
          const postT = t - finishAt;
          if (isHero) {
            const coastProgress = smoothstep(0, 1.8, postT);
            dist = lerp(finishTargetDist, heroStopDist, coastProgress);
            speed = (1 - coastProgress) * 52;
            lat = lerp(0, -1.2, coastProgress);
            exhaust = 0;
            rainLight = coastProgress < 0.95 ? 4.5 : 1.5; // Brake rain light bright while stopping
          } else {
            // Rivals continue smoothly past the celebration area down into Turn 1
            const coast = postT * 58;
            dist = finishTargetDist + coast;
            speed = 58;
            lat = r.gridSlot % 2 === 0 ? -4.2 : 4.2;
            exhaust = 0.1;
            rainLight = 0.4;
          }
        }

        // Dynamic suspension squat/brake pitch & cornering roll
        const poseNext = this.circuit.getPoseAtDistance(dist + 3.0, lat);
        const poseCurr = this.circuit.getPoseAtDistance(dist, lat);
        let dYaw = poseNext.yawRad - poseCurr.yawRad;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;

        const pitch = isHero && t > heroFinishTime && t < heroFinishTime + 1.6 ? 0.032 : raceElapsed < 1.8 ? -0.022 : 0;
        const roll = Math.max(-0.045, Math.min(0.045, dYaw * 1.4));
        r.car.setSuspension(pitch, roll, Math.sin(t * 28 + r.gridSlot) * 0.003);
      }

      // Apply exact circuit world pose
      const pose = this.circuit.getPoseAtDistance(dist, lat);
      r.car.root.position.set(pose.position.x, 0, pose.position.z);

      // Slight celebratory angle once Hero stops in Victory area
      let yaw = pose.yawRad;
      if (isHero && t > heroFinishTime + 1.2) {
        yaw += smoothstep(heroFinishTime + 1.2, heroFinishTime + 2.0, t) * 0.34;
      }
      r.car.root.rotation.set(0, yaw, 0);

      // Rotate wheels proportionally to exact distance traveled (zero sliding!)
      const deltaDist = Math.max(0, dist - r.prevDist);
      r.car.spinWheels(deltaDist > 50 ? 0 : deltaDist);
      r.prevDist = dist;

      r.car.setRainLight(rainLight);
      r.car.setExhaust(exhaust, t);

      // Hero Driver exits/raises arms in victory celebration (26.5s..30.0s)
      if (isHero) {
        r.car.setVictoryPose(t >= 26.5 ? smoothstep(26.5, 27.6, t) : 0);
      }
    }

    // 3. Update Launch Smoke (14.4s..16.2s)
    if (t >= 14.4 && t <= 16.3) {
      this.smokePoints.visible = true;
      const uSmoke = (t - 14.4) / 1.9;
      for (let i = 0; i < 120; i++) {
        const racer = this.racers[i % 11];
        const pose = this.circuit.getPoseAtDistance(racer.startDist - 1.5, racer.startLat);
        const spread = ((i * 37) % 100) / 100;
        this.smokePositions[i * 3] = pose.position.x + (spread - 0.5) * 2.4 * uSmoke;
        this.smokePositions[i * 3 + 1] = 0.25 + uSmoke * (1.2 + spread);
        this.smokePositions[i * 3 + 2] = pose.position.z - uSmoke * (2.5 + spread * 4);
      }
      this.smokePoints.geometry.attributes.position.needsUpdate = true;
      (this.smokePoints.material as THREE.PointsMaterial).opacity = Math.max(0, 0.34 * (1 - uSmoke));
    } else {
      this.smokePoints.visible = false;
    }

    // 4. Update Confetti & Fireworks (Scene 4: 24.5s..30.0s)
    if (t >= 24.5) {
      const vt = t - 24.5;
      this.confettiMesh.visible = true;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < this.confettiParticles.length; i++) {
        const p = this.confettiParticles[i];
        const py = ((p.y + p.vy * vt) % 14 + 14) % 14 + 0.4;
        dummy.position.set(
          p.x + Math.sin(vt * 2 + i) * 0.6,
          py,
          p.z + Math.cos(vt * 1.7 + i) * 0.6
        );
        dummy.rotation.set(vt * p.rotSpeed, vt * p.rotSpeed * 0.7, vt * 2);
        dummy.updateMatrix();
        this.confettiMesh.setMatrixAt(i, dummy.matrix);
      }
      this.confettiMesh.instanceMatrix.needsUpdate = true;

      // Fireworks bursts framed cleanly behind the finish gantry & stadium sky
      this.fireworkPoints.visible = true;
      const vCenter = this.circuit.getPoseAtDistance(this.circuit.finishDistance + 40, 0).position;
      const bursts = [
        { cx: vCenter.x - 10, cy: 11, cz: vCenter.z - 48, t0: 0.4, color: new THREE.Color('#FF3B30') },
        { cx: vCenter.x + 9, cy: 13, cz: vCenter.z - 52, t0: 1.5, color: new THREE.Color('#A3E84F') },
        { cx: vCenter.x - 3, cy: 12, cz: vCenter.z - 56, t0: 2.7, color: new THREE.Color('#38BDF8') },
        { cx: vCenter.x + 12, cy: 10, cz: vCenter.z - 44, t0: 3.4, color: new THREE.Color('#FACC15') }
      ];
      const perBurst = 90;
      for (let b = 0; b < bursts.length; b++) {
        const burst = bursts[b];
        const age = vt - burst.t0;
        for (let k = 0; k < perBurst; k++) {
          const idx = b * perBurst + k;
          if (age < 0 || age > 2.4) {
            this.fireworkPositions[idx * 3 + 1] = -50;
            continue;
          }
          const phi = Math.acos(1 - (2 * (k + 0.5)) / perBurst);
          const theta = Math.PI * (1 + Math.sqrt(5)) * k;
          const rad = age * 11.5 * (1 - age * 0.18);
          this.fireworkPositions[idx * 3] = burst.cx + Math.sin(phi) * Math.cos(theta) * rad;
          this.fireworkPositions[idx * 3 + 1] =
            burst.cy + Math.cos(phi) * rad - 0.5 * 3.8 * age * age;
          this.fireworkPositions[idx * 3 + 2] = burst.cz + Math.sin(phi) * Math.sin(theta) * rad;

          const fade = Math.max(0, 1 - age / 2.4);
          this.fireworkColors[idx * 3] = burst.color.r * fade;
          this.fireworkColors[idx * 3 + 1] = burst.color.g * fade;
          this.fireworkColors[idx * 3 + 2] = burst.color.b * fade;
        }
      }
      this.fireworkPoints.geometry.attributes.position.needsUpdate = true;
      this.fireworkPoints.geometry.attributes.color.needsUpdate = true;
    } else {
      this.confettiMesh.visible = false;
      this.fireworkPoints.visible = false;
    }

    // 5. Update Smooth Cinematic Camera Rig
    this.updateCamera(t);
  }

  private updateCamera(t: number): void {
    const heroPos = this.heroCar.root.position;
    const heroYaw = this.heroCar.root.rotation.y;
    const heroForward = new THREE.Vector3(Math.sin(heroYaw), 0, Math.cos(heroYaw));
    const heroRight = new THREE.Vector3(-heroForward.z, 0, heroForward.x);

    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    let segment = 0;

    if (t < 3.0) {
      segment = 0;
      const u = smoothstep(0, 3.0, t);
      targetPos.set(
        lerp(-10.5, -4.6, u),
        lerp(3.6, 1.35, u),
        lerp(heroPos.z + 18, heroPos.z + 6.4, u)
      );
      targetLook.set(heroPos.x, 0.52, heroPos.z + 0.5);
    } else if (t < 5.0) {
      segment = 1;
      const u = smoothstep(3.0, 5.0, t);
      targetPos.set(lerp(-2.35, -2.05, u), lerp(0.56, 0.68, u), heroPos.z + lerp(3.2, 1.75, u));
      targetLook.set(heroPos.x - 0.15, 0.36, heroPos.z + 1.85);
    } else if (t < 7.0) {
      segment = 2;
      const u = smoothstep(5.0, 7.0, t);
      targetPos.set(-4.35, 0.88, heroPos.z + lerp(1.5, -1.7, u));
      targetLook.set(heroPos.x, 0.48, heroPos.z + lerp(0.2, -0.35, u));
    } else if (t < 10.0) {
      segment = 3;
      const u = smoothstep(7.0, 10.0, t);
      targetPos.set(lerp(-2.5, -0.75, u), lerp(1.05, 1.28, u), heroPos.z + lerp(-3.1, -4.5, u));
      targetLook.set(heroPos.x, 0.56, heroPos.z + 0.4);
    } else if (t < 12.2) {
      segment = 4;
      const u = smoothstep(10.0, 12.2, t);
      const gridMidZ = -28;
      targetPos.set(lerp(9.0, -5.5, u), lerp(16.5, 6.2, u), lerp(gridMidZ - 26, gridMidZ + 34, u));
      targetLook.set(0, 0.8, lerp(gridMidZ - 4, gridMidZ + 8, u));
    } else if (t < 15.0) {
      segment = 5;
      const u = smoothstep(12.2, 15.0, t);
      const gantryZ = this.circuit.getPoseAtDistance(this.circuit.finishDistance, 0).position.z;
      targetPos.set(lerp(2.4, -1.6, u), lerp(1.3, 1.5, u), lerp(gantryZ + 4, gantryZ + 7, u));
      targetLook.set(0, lerp(3.0, 1.1, smoothstep(13.8, 14.9, t)), lerp(gantryZ - 26, gantryZ - 16, u));
    } else if (t < 18.2) {
      segment = 6;
      targetPos
        .copy(heroPos)
        .addScaledVector(heroForward, -6.9)
        .addScaledVector(heroRight, -1.1)
        .add(new THREE.Vector3(0, 2.15, 0));
      targetLook.copy(heroPos).addScaledVector(heroForward, 9.5).add(new THREE.Vector3(0, 0.75, 0));
    } else if (t < 21.4) {
      segment = 7;
      const u = smoothstep(18.2, 21.4, t);
      targetPos
        .copy(heroPos)
        .addScaledVector(heroForward, lerp(9.2, 7.6, u))
        .addScaledVector(heroRight, lerp(-2.2, 2.2, u))
        .add(new THREE.Vector3(0, 2.15, 0));
      targetLook.copy(heroPos).addScaledVector(heroForward, 0.8).add(new THREE.Vector3(0, 0.55, 0));
    } else if (t < 24.0) {
      segment = 8;
      const u = smoothstep(21.4, 24.0, t);
      targetPos
        .copy(heroPos)
        .addScaledVector(heroForward, lerp(4.2, -5.8, u))
        .addScaledVector(heroRight, lerp(3.4, 1.4, u))
        .add(new THREE.Vector3(0, lerp(1.1, 1.85, u), 0));
      targetLook.copy(heroPos).addScaledVector(heroForward, 4.5).add(new THREE.Vector3(0, 0.6, 0));
    } else if (t < 26.2) {
      segment = 9;
      const u = smoothstep(24.0, 26.2, t);
      const finishZ = this.circuit.getPoseAtDistance(this.circuit.finishDistance, 0).position.z;
      const stopZ = this.circuit.getPoseAtDistance(this.circuit.finishDistance + 40, 0).position.z;
      targetPos.set(lerp(-5.6, -4.6, u), lerp(1.85, 1.45, u), lerp(finishZ + 12, stopZ + 4, u));
      targetLook.copy(heroPos).add(new THREE.Vector3(0, 0.65, 0));
    } else {
      segment = 10;
      const u = smoothstep(26.2, 30.0, t);
      const orbitAngle = heroYaw - 0.55 + u * 0.95;
      const radius = lerp(5.4, 4.5, u);
      targetPos.set(
        heroPos.x + Math.sin(orbitAngle) * radius,
        lerp(1.15, 0.92, u),
        heroPos.z + Math.cos(orbitAngle) * radius
      );
      targetLook.set(heroPos.x, lerp(0.85, 1.05, u), heroPos.z);
    }

    const hardCut = segment !== this.lastCameraSegment;
    this.lastCameraSegment = segment;

    if (!this.camInitialized || hardCut) {
      this.camPosSmooth.copy(targetPos);
      this.camLookSmooth.copy(targetLook);
      this.camInitialized = true;
    } else {
      this.camPosSmooth.lerp(targetPos, 0.25);
      this.camLookSmooth.lerp(targetLook, 0.28);
    }

    this.camera.position.copy(this.camPosSmooth);
    this.camera.lookAt(this.camLookSmooth);
  }

  public dispose(): void {
    this.envRT?.dispose();
  }
}
