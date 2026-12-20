import * as THREE from 'three';
import {
  createCarbonFiberTexture,
  createLightningDecalTexture,
  createTyreTreadTexture
} from '../materials/textures.js';

export interface CarLiverySpec {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  wheelColor: string;
  helmetColor: string;
  hasLightningDecal?: boolean;
  raceNumber: number;
}

/**
 * Hero Car matches Bob's exact customized Formula car design:
 * Deep racing-red body (#7E1210 / #4c0d0b), light blue lower chassis & wing accents (#7390d3),
 * distinctive lime-green lightning emblem (#a3e84f), and black tires with green rims (#61fb56).
 */
export const HERO_CAR_LIVERY: CarLiverySpec = {
  id: 'hero',
  name: 'Formula Typing Hero #7',
  primaryColor: '#96120F',
  secondaryColor: '#7390D3',
  accentColor: '#A3E84F',
  wheelColor: '#61FB56',
  helmetColor: '#A3E84F',
  hasLightningDecal: true,
  raceNumber: 7
};

export const RIVAL_LIVERIES: CarLiverySpec[] = [
  {
    id: 'rival-1',
    name: 'Cobalt Works',
    primaryColor: '#0F4C81',
    secondaryColor: '#E2E8F0',
    accentColor: '#38BDF8',
    wheelColor: '#CBD5E1',
    helmetColor: '#38BDF8',
    raceNumber: 11
  },
  {
    id: 'rival-2',
    name: 'Papaya Aero',
    primaryColor: '#EA580C',
    secondaryColor: '#18181B',
    accentColor: '#FACC15',
    wheelColor: '#F97316',
    helmetColor: '#FACC15',
    raceNumber: 4
  },
  {
    id: 'rival-3',
    name: 'Emerald Racing',
    primaryColor: '#065F46',
    secondaryColor: '#111827',
    accentColor: '#34D399',
    wheelColor: '#A7F3D0',
    helmetColor: '#FFFFFF',
    raceNumber: 18
  },
  {
    id: 'rival-4',
    name: 'Silver Arrow',
    primaryColor: '#94A3B8',
    secondaryColor: '#0F172A',
    accentColor: '#00E5FF',
    wheelColor: '#E2E8F0',
    helmetColor: '#00E5FF',
    raceNumber: 63
  },
  {
    id: 'rival-5',
    name: 'Midnight Violet',
    primaryColor: '#4C1D95',
    secondaryColor: '#09090B',
    accentColor: '#F472B6',
    wheelColor: '#C084FC',
    helmetColor: '#F472B6',
    raceNumber: 22
  },
  {
    id: 'rival-6',
    name: 'Gold Carbon',
    primaryColor: '#18181B',
    secondaryColor: '#CA8A04',
    accentColor: '#FDE047',
    wheelColor: '#EAB308',
    helmetColor: '#FDE047',
    raceNumber: 1
  },
  {
    id: 'rival-7',
    name: 'Pearl Motorsport',
    primaryColor: '#E2E8F0',
    secondaryColor: '#1E293B',
    accentColor: '#E10600',
    wheelColor: '#94A3B8',
    helmetColor: '#E10600',
    raceNumber: 27
  },
  {
    id: 'rival-8',
    name: 'Cyan Viper',
    primaryColor: '#0E7490',
    secondaryColor: '#0F172A',
    accentColor: '#22D3EE',
    wheelColor: '#67E8F9',
    helmetColor: '#FFFFFF',
    raceNumber: 55
  },
  {
    id: 'rival-9',
    name: 'Amber Velocity',
    primaryColor: '#B45309',
    secondaryColor: '#1C1917',
    accentColor: '#FBBF24',
    wheelColor: '#D97706',
    helmetColor: '#FBBF24',
    raceNumber: 31
  },
  {
    id: 'rival-10',
    name: 'Obsidian Apex',
    primaryColor: '#27272A',
    secondaryColor: '#3F3F46',
    accentColor: '#F43F5E',
    wheelColor: '#A1A1AA',
    helmetColor: '#F43F5E',
    raceNumber: 88
  }
];

export interface FormulaCarInstance {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  wheels: THREE.Group[];
  wheelRadii: number[];
  rainLightMat: THREE.MeshStandardMaterial;
  exhaustFlame: THREE.Mesh;
  exhaustLight: THREE.PointLight;
  driverGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  setRainLight: (intensity: number) => void;
  setExhaust: (intensity: number, timeSec: number) => void;
  setVictoryPose: (amount: number) => void;
  spinWheels: (distanceDelta: number) => void;
  setSuspension: (pitchRad: number, rollRad: number, heaveY: number) => void;
}

let sharedCarbonTex: THREE.CanvasTexture | null = null;
let sharedTreadTex: THREE.CanvasTexture | null = null;

function getSharedTextures() {
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonFiberTexture();
  if (!sharedTreadTex) sharedTreadTex = createTyreTreadTexture();
  return { carbonTex: sharedCarbonTex, treadTex: sharedTreadTex };
}

function createWheelAssembly(
  radius: number,
  width: number,
  rimColor: string,
  accentColor: string,
  treadTex: THREE.CanvasTexture
): THREE.Group {
  const wheel = new THREE.Group();

  // Rubber racing tyre (cylinder along Z axis so wheel rolls along +Z / forward +X depending on car axis)
  // Car forward = +Z in local space; axle along X axis
  const tyreGeo = new THREE.CylinderGeometry(radius, radius, width, 36, 1);
  tyreGeo.rotateZ(Math.PI / 2);
  const tyreMat = new THREE.MeshStandardMaterial({
    color: '#17191E',
    map: treadTex,
    roughness: 0.78,
    metalness: 0.08
  });
  const tyre = new THREE.Mesh(tyreGeo, tyreMat);
  tyre.castShadow = true;
  tyre.receiveShadow = true;
  wheel.add(tyre);

  // Sidewall accent stripes (both sides)
  const stripeGeo = new THREE.TorusGeometry(radius * 0.78, 0.011, 10, 36);
  stripeGeo.rotateY(Math.PI / 2);
  const stripeMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.4,
    metalness: 0.25
  });
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.x = side * (width * 0.502);
    wheel.add(stripe);
  }

  // Deep matte inner barrel
  const barrelGeo = new THREE.CylinderGeometry(radius * 0.61, radius * 0.61, width * 0.96, 28);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrelMat = new THREE.MeshStandardMaterial({
    color: '#101216',
    roughness: 0.45,
    metalness: 0.7
  });
  wheel.add(new THREE.Mesh(barrelGeo, barrelMat));

  // Colored 7-spoke alloy rim + outer rim lip
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.22,
    metalness: 0.82
  });
  const rimLipGeo = new THREE.TorusGeometry(radius * 0.59, 0.018, 12, 32);
  rimLipGeo.rotateY(Math.PI / 2);

  const spokeGeo = new THREE.BoxGeometry(0.035, radius * 0.56, 0.028);
  const nutMat = new THREE.MeshStandardMaterial({
    color: '#E10600',
    roughness: 0.25,
    metalness: 0.85
  });
  const nutGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.05, 16);
  nutGeo.rotateZ(Math.PI / 2);

  for (const side of [-1, 1]) {
    const lip = new THREE.Mesh(rimLipGeo, rimMat);
    lip.position.x = side * (width * 0.47);
    wheel.add(lip);

    for (let s = 0; s < 7; s++) {
      const angle = (s * Math.PI * 2) / 7;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(
        side * (width * 0.485),
        Math.cos(angle) * (radius * 0.29),
        Math.sin(angle) * (radius * 0.29)
      );
      spoke.rotation.x = angle;
      wheel.add(spoke);
    }

    const nut = new THREE.Mesh(nutGeo, nutMat);
    nut.position.x = side * (width * 0.5);
    wheel.add(nut);
  }

  return wheel;
}

/**
 * Builds a complete high-detail 3D Formula racing car oriented facing +Z in local space.
 */
export function buildFormulaCar(spec: CarLiverySpec): FormulaCarInstance {
  const { carbonTex, treadTex } = getSharedTextures();

  const root = new THREE.Group();
  root.name = `FormulaCar_${spec.id}`;

  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.primaryColor,
    roughness: 0.22,
    metalness: 0.48,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12
  });

  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: spec.secondaryColor,
    roughness: 0.28,
    metalness: 0.42,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    roughness: 0.3,
    metalness: 0.4
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#1A1D24',
    map: carbonTex,
    roughness: 0.42,
    metalness: 0.35
  });

  // 1. Carbon-Fiber Floor Plank & Diffuser (sits cleanly at y = 0.08m above asphalt)
  const floorGeo = new THREE.BoxGeometry(1.56, 0.045, 4.15);
  const floor = new THREE.Mesh(floorGeo, carbonMat);
  floor.position.set(0, 0.09, -0.15);
  floor.castShadow = true;
  floor.receiveShadow = true;
  chassisGroup.add(floor);

  // Light-blue / secondary lower chassis skirt rails along both floor edges
  const skirtGeo = new THREE.BoxGeometry(0.09, 0.11, 2.75);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, secondaryMat);
    skirt.position.set(side * 0.76, 0.135, -0.12);
    skirt.castShadow = true;
    chassisGroup.add(skirt);
  }

  // Rear diffuser fins
  const diffuserGeo = new THREE.BoxGeometry(1.1, 0.18, 0.42);
  const diffuser = new THREE.Mesh(diffuserGeo, carbonMat);
  diffuser.position.set(0, 0.17, -2.25);
  diffuser.rotation.x = -0.22;
  chassisGroup.add(diffuser);

  // 2. Sculpted Rounded Monocoque Tub & Seamless Nose Cone (+Z forward)
  const tubShape = new THREE.Shape();
  tubShape.moveTo(-0.34, -0.19);
  tubShape.lineTo(0.34, -0.19);
  tubShape.quadraticCurveTo(0.37, 0.12, 0.25, 0.21);
  tubShape.lineTo(-0.25, 0.21);
  tubShape.quadraticCurveTo(-0.37, 0.12, -0.34, -0.19);

  const tubGeo = new THREE.ExtrudeGeometry(tubShape, {
    depth: 2.25,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3
  });
  tubGeo.translate(0, 0, -1.12);
  const tub = new THREE.Mesh(tubGeo, bodyMat);
  tub.position.set(0, 0.35, 0.48);
  tub.castShadow = true;
  tub.receiveShadow = true;
  chassisGroup.add(tub);

  // Tapered aerodynamic nose cone seamlessly extending to front wing
  const noseGeo = new THREE.CylinderGeometry(0.11, 0.32, 1.5, 24);
  noseGeo.rotateX(Math.PI / 2);
  noseGeo.scale(1.12, 0.52, 1.0);
  const nose = new THREE.Mesh(noseGeo, bodyMat);
  nose.position.set(0, 0.28, 2.08);
  nose.rotation.x = 0.095;
  nose.castShadow = true;
  chassisGroup.add(nose);

  // Secondary lower nose chin strip
  const noseChinGeo = new THREE.BoxGeometry(0.32, 0.055, 1.25);
  const noseChin = new THREE.Mesh(noseChinGeo, secondaryMat);
  noseChin.position.set(0, 0.17, 2.02);
  noseChin.rotation.x = 0.06;
  chassisGroup.add(noseChin);

  // 3. Sculpted Sidepods with Radiator Intakes & Crisp Green Lightning Emblem
  const sidepodShape = new THREE.Shape();
  sidepodShape.moveTo(-0.22, -0.18);
  sidepodShape.lineTo(0.22, -0.18);
  sidepodShape.quadraticCurveTo(0.25, 0.14, 0.12, 0.2);
  sidepodShape.lineTo(-0.16, 0.2);
  sidepodShape.quadraticCurveTo(-0.24, 0.12, -0.22, -0.18);

  const sidepodGeo = new THREE.ExtrudeGeometry(sidepodShape, {
    depth: 1.82,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3
  });
  sidepodGeo.translate(0, 0, -0.91);

  const decalTexL = createLightningDecalTexture(spec.primaryColor, spec.accentColor, false);
  const decalTexR = createLightningDecalTexture(spec.primaryColor, spec.accentColor, true);

  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(sidepodGeo, bodyMat);
    pod.position.set(side * 0.52, 0.33, -0.22);
    pod.rotation.y = side * -0.07;
    pod.castShadow = true;
    pod.receiveShadow = true;
    chassisGroup.add(pod);

    // Dedicated flush UV-mapped decal panel for crisp Green Lightning emblem on both flanks
    if (spec.hasLightningDecal) {
      const decalMat = new THREE.MeshPhysicalMaterial({
        map: side === -1 ? decalTexL : decalTexR,
        roughness: 0.2,
        metalness: 0.4,
        clearcoat: 1.0,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      const decalPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.33), decalMat);
      decalPanel.position.set(side * 0.785, 0.33, -0.22);
      decalPanel.rotation.y = side === -1 ? -Math.PI / 2 - 0.07 : Math.PI / 2 + 0.07;
      chassisGroup.add(decalPanel);
    }

    // Sidepod dark radiator intake mouth
    const intakeGeo = new THREE.BoxGeometry(0.38, 0.28, 0.14);
    const intake = new THREE.Mesh(intakeGeo, carbonMat);
    intake.position.set(side * 0.53, 0.35, 0.7);
    chassisGroup.add(intake);

    // Accent trim around intake
    const lipGeo = new THREE.BoxGeometry(0.4, 0.035, 0.16);
    const lip = new THREE.Mesh(lipGeo, accentMat);
    lip.position.set(side * 0.53, 0.5, 0.69);
    chassisGroup.add(lip);
  }

  // 4. Swept Engine Cover, Integrated Roll-Hoop Airbox & Shark Fin (zero floating gaps)
  const cowlShape = new THREE.Shape();
  cowlShape.moveTo(-1.85, 0.18);
  cowlShape.lineTo(-0.15, 0.18);
  cowlShape.lineTo(-0.08, 0.88);
  cowlShape.lineTo(-0.42, 0.88);
  cowlShape.quadraticCurveTo(-0.95, 0.68, -1.85, 0.38);
  cowlShape.closePath();

  const cowlGeo = new THREE.ExtrudeGeometry(cowlShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2
  });
  cowlGeo.translate(0, 0, -0.16);
  cowlGeo.rotateY(-Math.PI / 2);
  const engineCowl = new THREE.Mesh(cowlGeo, bodyMat);
  engineCowl.position.set(0, 0.12, -0.02);
  engineCowl.castShadow = true;
  chassisGroup.add(engineCowl);

  // Dark airbox intake opening above helmet
  const airboxHole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08), carbonMat);
  airboxHole.position.set(0, 0.91, -0.12);
  chassisGroup.add(airboxHole);

  // T-cam pod on top of airbox
  const tcamGeo = new THREE.BoxGeometry(0.34, 0.032, 0.075);
  const tcam = new THREE.Mesh(tcamGeo, carbonMat);
  tcam.position.set(0, 1.03, -0.2);
  chassisGroup.add(tcam);

  // 5. Multi-Element Front Wing (width ~1.98m)
  const fwGroup = new THREE.Group();
  fwGroup.position.set(0, 0.13, 2.66);
  chassisGroup.add(fwGroup);

  const fwMain = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.035, 0.36), carbonMat);
  fwMain.castShadow = true;
  fwGroup.add(fwMain);

  const fwFlap1 = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.028, 0.18), bodyMat);
  fwFlap1.position.set(0, 0.045, -0.06);
  fwFlap1.rotation.x = 0.22;
  fwGroup.add(fwFlap1);

  const fwFlap2 = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.026, 0.14), secondaryMat);
  fwFlap2.position.set(0, 0.085, -0.13);
  fwFlap2.rotation.x = 0.34;
  fwGroup.add(fwFlap2);

  for (const side of [-1, 1]) {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.44), secondaryMat);
    endplate.position.set(side * 0.99, 0.09, -0.02);
    endplate.castShadow = true;
    fwGroup.add(endplate);

    const endAccent = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.03, 0.4), accentMat);
    endAccent.position.set(side * 0.99, 0.17, -0.02);
    fwGroup.add(endAccent);
  }

  // 6. High-Downforce Rear Wing + Louvered Endplates + Rain LED
  const rwGroup = new THREE.Group();
  rwGroup.position.set(0, 0.78, -2.18);
  chassisGroup.add(rwGroup);

  // Pylons
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.46, 0.22), carbonMat);
    pylon.position.set(side * 0.14, -0.22, 0.05);
    rwGroup.add(pylon);
  }

  // Main rear plane + upper DRS flap
  const rwMain = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.04, 0.32), carbonMat);
  rwMain.rotation.x = 0.24;
  rwMain.castShadow = true;
  rwGroup.add(rwMain);

  const rwTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.045, 0.2), bodyMat);
  rwTop.position.set(0, 0.14, -0.08);
  rwTop.rotation.x = 0.42;
  rwTop.castShadow = true;
  rwGroup.add(rwTop);

  for (const side of [-1, 1]) {
    const rwEnd = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.48, 0.48), secondaryMat);
    rwEnd.position.set(side * 0.59, -0.06, -0.02);
    rwEnd.castShadow = true;
    rwGroup.add(rwEnd);

    // Horizontal louver slits matching reference silhouette
    for (let l = 0; l < 4; l++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.015, 0.24), accentMat);
      louver.position.set(side * 0.59, 0.08 - l * 0.045, -0.05);
      rwGroup.add(louver);
    }
  }

  // Central FIA Rear Rain / Brake Light
  const rainLightMat = new THREE.MeshStandardMaterial({
    color: '#FF1A1A',
    emissive: '#FF0000',
    emissiveIntensity: 0.2,
    roughness: 0.2
  });
  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.06), rainLightMat);
  rainLight.position.set(0, 0.27, -2.35);
  chassisGroup.add(rainLight);

  // Exhaust tailpipe & dynamic flame cone
  const pipeGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.22, 16);
  pipeGeo.rotateX(Math.PI / 2);
  const pipe = new THREE.Mesh(
    pipeGeo,
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.9, roughness: 0.25 })
  );
  pipe.position.set(0, 0.36, -2.26);
  chassisGroup.add(pipe);

  const flameGeo = new THREE.ConeGeometry(0.08, 0.65, 12);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: '#FF7A18',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const exhaustFlame = new THREE.Mesh(flameGeo, flameMat);
  exhaustFlame.position.set(0, 0.36, -2.62);
  chassisGroup.add(exhaustFlame);

  const exhaustLight = new THREE.PointLight('#FF6B1A', 0, 3.2);
  exhaustLight.position.set(0, 0.38, -2.55);
  chassisGroup.add(exhaustLight);

  // 7. Titanium Halo & Cockpit Rim
  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.27, 0.61, 0.05),
    new THREE.Vector3(-0.24, 0.72, 0.42),
    new THREE.Vector3(0, 0.74, 0.68),
    new THREE.Vector3(0.24, 0.72, 0.42),
    new THREE.Vector3(0.27, 0.61, 0.05)
  ]);
  const haloArch = new THREE.Mesh(new THREE.TubeGeometry(haloCurve, 24, 0.028, 10, false), carbonMat);
  haloArch.castShadow = true;
  chassisGroup.add(haloArch);

  const haloPillarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.74, 0.68),
    new THREE.Vector3(0, 0.56, 0.85)
  ]);
  const haloPillar = new THREE.Mesh(
    new THREE.TubeGeometry(haloPillarCurve, 8, 0.025, 8, false),
    carbonMat
  );
  chassisGroup.add(haloPillar);

  // 8. Articulated 3D Driver (helmet, visor, suit, animated victory arms)
  const driverGroup = new THREE.Group();
  driverGroup.position.set(0, 0.42, 0.16);
  chassisGroup.add(driverGroup);

  const suitMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    roughness: 0.7
  });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.24), suitMat);
  torso.position.set(0, 0.08, 0);
  driverGroup.add(torso);

  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: spec.helmetColor,
    roughness: 0.15,
    metalness: 0.3,
    clearcoat: 1.0
  });
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 16), helmetMat);
  helmet.position.set(0, 0.26, 0.02);
  helmet.castShadow = true;
  driverGroup.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.21, 0.075, 0.14),
    new THREE.MeshPhysicalMaterial({
      color: '#0F172A',
      metalness: 0.9,
      roughness: 0.08,
      clearcoat: 1.0
    })
  );
  visor.position.set(0, 0.265, 0.085);
  driverGroup.add(visor);

  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.19, 0.16, 0.02);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.26, 10), suitMat);
    upper.position.set(0, -0.02, 0.11);
    upper.rotation.x = Math.PI / 2.3;
    arm.add(upper);

    const glove = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 10, 10),
      new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.6 })
    );
    glove.position.set(0, -0.05, 0.23);
    arm.add(glove);
    return arm;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  driverGroup.add(leftArm, rightArm);

  // 9. Suspension Wishbones & 4 Wheels Seated Flush on y = 0
  const frontR = 0.35;
  const rearR = 0.37;
  const frontZ = 1.65;
  const rearZ = -1.62;
  const frontX = 0.84;
  const rearX = 0.86;

  const wishboneMat = carbonMat;
  for (const [zPos, xDist, yWheel] of [
    [frontZ, frontX, frontR],
    [rearZ, rearX, rearR]
  ] as const) {
    for (const side of [-1, 1]) {
      const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.024, 0.065), wishboneMat);
      upperArm.position.set(side * (xDist * 0.56), yWheel + 0.08, zPos);
      upperArm.rotation.z = side * -0.14;
      chassisGroup.add(upperArm);

      const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.024, 0.08), wishboneMat);
      lowerArm.position.set(side * (xDist * 0.56), yWheel - 0.06, zPos);
      lowerArm.rotation.z = side * 0.06;
      chassisGroup.add(lowerArm);
    }
  }

  const wheels: THREE.Group[] = [];
  const wheelRadii: number[] = [];

  const fl = createWheelAssembly(frontR, 0.32, spec.wheelColor, spec.accentColor, treadTex);
  fl.position.set(frontX, frontR, frontZ);
  const fr = createWheelAssembly(frontR, 0.32, spec.wheelColor, spec.accentColor, treadTex);
  fr.position.set(-frontX, frontR, frontZ);

  const rl = createWheelAssembly(rearR, 0.4, spec.wheelColor, spec.accentColor, treadTex);
  rl.position.set(rearX, rearR, rearZ);
  const rr = createWheelAssembly(rearR, 0.4, spec.wheelColor, spec.accentColor, treadTex);
  rr.position.set(-rearX, rearR, rearZ);

  root.add(fl, fr, rl, rr);
  wheels.push(fl, fr, rl, rr);
  wheelRadii.push(frontR, frontR, rearR, rearR);

  return {
    root,
    chassisGroup,
    wheels,
    wheelRadii,
    rainLightMat,
    exhaustFlame,
    exhaustLight,
    driverGroup,
    leftArm,
    rightArm,
    setRainLight(intensity: number) {
      rainLightMat.emissiveIntensity = intensity;
    },
    setExhaust(intensity: number, timeSec: number) {
      const mat = exhaustFlame.material as THREE.MeshBasicMaterial;
      if (intensity <= 0.02) {
        mat.opacity = 0;
        exhaustLight.intensity = 0;
        return;
      }
      const flicker = 0.78 + 0.22 * Math.sin(timeSec * 65);
      mat.opacity = Math.min(0.92, intensity * flicker);
      const scaleLen = 0.55 + intensity * 0.85 * flicker;
      exhaustFlame.scale.set(0.85 + intensity * 0.25, 0.85 + intensity * 0.25, scaleLen);
      exhaustLight.intensity = intensity * 3.5 * flicker;
    },
    setVictoryPose(amount: number) {
      const clamped = Math.max(0, Math.min(1, amount));
      // Driver rises slightly out of cockpit and raises both arms in celebration
      driverGroup.position.y = 0.42 + clamped * 0.34;
      leftArm.rotation.x = -clamped * 2.15;
      rightArm.rotation.x = -clamped * 2.15;
      leftArm.rotation.z = clamped * 0.42;
      rightArm.rotation.z = -clamped * 0.42;
    },
    spinWheels(distanceDelta: number) {
      for (let i = 0; i < wheels.length; i++) {
        wheels[i].rotation.x += distanceDelta / wheelRadii[i];
      }
    },
    setSuspension(pitchRad: number, rollRad: number, heaveY: number) {
      chassisGroup.rotation.x = pitchRad;
      chassisGroup.rotation.z = rollRad;
      chassisGroup.position.y = heaveY;
    }
  };
}
