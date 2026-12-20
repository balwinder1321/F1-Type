import * as THREE from 'three';
import { createAsphaltTextures, createCheckeredFlagTexture } from '../materials/textures.js';

export interface CircuitPose {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  yawRad: number;
}

export interface GrandPrixCircuitHandle {
  group: THREE.Group;
  trackLength: number;
  finishDistance: number;
  getPoseAtDistance: (distanceMeters: number, lateralOffsetMeters?: number) => CircuitPose;
  setStartLights: (litCount: number) => void;
  setCheckeredFlagWave: (timeSec: number, active: boolean) => void;
  setCrowdCheering: (timeSec: number, excitement: number) => void;
  setStadiumFloodlights: (intensity: number) => void;
}

export function buildGrandPrixCircuit(): GrandPrixCircuitHandle {
  const group = new THREE.Group();
  group.name = 'GrandPrixCircuit';

  // Closed ~760m Grand Prix loop: long straight along +Z (x = 0), sweeping Turn 1, Esses, Backstraight, Stadium Corner
  const controlPoints = [
    new THREE.Vector3(0, 0, -90),     // Grid back
    new THREE.Vector3(0, 0, 0),       // Start/Finish Gantry
    new THREE.Vector3(0, 0, 95),      // Victory Stadium & Turn 1 entry
    new THREE.Vector3(42, 0, 175),    // Turn 1 apex (right-hander)
    new THREE.Vector3(125, 0, 190),   // Turn 2 exit
    new THREE.Vector3(185, 0, 125),   // Fast Esses right
    new THREE.Vector3(165, 0, 35),    // Fast Esses left
    new THREE.Vector3(195, 0, -55),   // Backstraight sweeper
    new THREE.Vector3(155, 0, -145),  // Hairpin entry
    new THREE.Vector3(72, 0, -165),   // Hairpin exit
    new THREE.Vector3(14, 0, -142)    // Final corner onto main straight
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const trackLength = curve.getLength();
  const trackWidth = 14.5;
  const halfW = trackWidth / 2;
  const finishDistance = 90; // Gantry sits at (0,0,0), 90m past controlPoints[0]

  // 1. Ground Terrain Plane (dark motorsport tarmac/grass apron)
  const groundGeo = new THREE.PlaneGeometry(1400, 1400);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: '#12161B',
    roughness: 0.92,
    metalness: 0.05
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  group.add(ground);

  // Subtle dark green/slate infield grass islands
  const infieldGeo = new THREE.PlaneGeometry(130, 260);
  infieldGeo.rotateX(-Math.PI / 2);
  const infieldMat = new THREE.MeshStandardMaterial({
    color: '#16241B',
    roughness: 0.95
  });
  const infield = new THREE.Mesh(infieldGeo, infieldMat);
  infield.position.set(95, -0.025, 15);
  infield.receiveShadow = true;
  group.add(infield);

  // 2. Ribbon Asphalt Track Surface + Painted Apex Kerbs + Barriers
  const segments = 360;
  const { map: asphaltMap, roughnessMap } = createAsphaltTextures();

  const roadPositions: number[] = [];
  const roadNormals: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  const kerbLeftPositions: number[] = [];
  const kerbLeftColors: number[] = [];
  const kerbLeftIndices: number[] = [];

  const kerbRightPositions: number[] = [];
  const kerbRightColors: number[] = [];
  const kerbRightIndices: number[] = [];

  const barrierLeftPts: THREE.Vector3[] = [];
  const barrierRightPts: THREE.Vector3[] = [];

  for (let i = 0; i <= segments; i++) {
    const u = (i % segments) / segments;
    const pt = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

    const pLeft = pt.clone().addScaledVector(right, -halfW);
    const pRight = pt.clone().addScaledVector(right, halfW);

    roadPositions.push(pLeft.x, 0.0, pLeft.z, pRight.x, 0.0, pRight.z);
    roadNormals.push(0, 1, 0, 0, 1, 0);
    roadUvs.push(0, i / segments, 1, i / segments);

    if (i < segments) {
      const base = i * 2;
      roadIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }

    // Kerbs (red/white alternating segments)
    const isRed = Math.floor(i / 2) % 2 === 0;
    const cR = isRed ? 0.88 : 0.94;
    const cG = isRed ? 0.04 : 0.95;
    const cB = isRed ? 0.02 : 0.96;

    const kLIn = pt.clone().addScaledVector(right, -halfW - 0.02);
    const kLOut = pt.clone().addScaledVector(right, -halfW - 0.95);
    kerbLeftPositions.push(kLIn.x, 0.015, kLIn.z, kLOut.x, 0.025, kLOut.z);
    kerbLeftColors.push(cR, cG, cB, cR, cG, cB);

    const kRIn = pt.clone().addScaledVector(right, halfW + 0.02);
    const kROut = pt.clone().addScaledVector(right, halfW + 0.95);
    kerbRightPositions.push(kRIn.x, 0.015, kRIn.z, kROut.x, 0.025, kROut.z);
    kerbRightColors.push(cR, cG, cB, cR, cG, cB);

    if (i < segments) {
      const kb = i * 2;
      kerbLeftIndices.push(kb, kb + 1, kb + 2, kb + 1, kb + 3, kb + 2);
      kerbRightIndices.push(kb, kb + 2, kb + 1, kb + 1, kb + 2, kb + 3);
    }

    barrierLeftPts.push(pt.clone().addScaledVector(right, -halfW - 3.8));
    barrierRightPts.push(pt.clone().addScaledVector(right, halfW + 3.8));
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);

  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltMap,
    roughnessMap,
    roughness: 0.72,
    metalness: 0.12
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const buildKerbMesh = (positions: number[], colors: number[], indices: number[]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  };
  group.add(buildKerbMesh(kerbLeftPositions, kerbLeftColors, kerbLeftIndices));
  group.add(buildKerbMesh(kerbRightPositions, kerbRightColors, kerbRightIndices));

  // Trackside metallic Armco/Tecpro barriers
  const barrierMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    metalness: 0.72,
    roughness: 0.35
  });
  const redWallMat = new THREE.MeshStandardMaterial({
    color: '#B91C1C',
    roughness: 0.5
  });
  for (let i = 0; i < segments; i += 2) {
    const next = (i + 2) % segments;
    for (const pts of [barrierLeftPts, barrierRightPts]) {
      const a = pts[i];
      const b = pts[next];
      const mid = a.clone().lerp(b, 0.5);
      const len = a.distanceTo(b);
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.95, len + 0.2),
        i % 8 === 0 ? redWallMat : barrierMat
      );
      wall.position.set(mid.x, 0.47, mid.z);
      wall.lookAt(b.x, 0.47, b.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);
    }
  }

  // 3. Helper to query exact world position & tangent along the closed spline
  const getPoseAtDistance = (distanceMeters: number, lateralOffsetMeters = 0): CircuitPose => {
    const wrapped = ((distanceMeters % trackLength) + trackLength) % trackLength;
    const u = wrapped / trackLength;
    const pt = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const position = pt.clone().addScaledVector(right, lateralOffsetMeters);
    const yawRad = Math.atan2(tangent.x, tangent.z);
    return { position, tangent, right, yawRad };
  };

  // 4. Painted Start/Finish Line & 11 Staggered FIA Grid Boxes
  const finishPose = getPoseAtDistance(finishDistance, 0);
  const checkerTex = createCheckeredFlagTexture();
  const finishStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(trackWidth - 1.2, 2.2),
    new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.65 })
  );
  finishStrip.rotation.x = -Math.PI / 2;
  finishStrip.rotation.z = finishPose.yawRad;
  finishStrip.position.set(finishPose.position.x, 0.012, finishPose.position.z);
  finishStrip.receiveShadow = true;
  group.add(finishStrip);

  const gridLineMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.7 });
  for (let slot = 0; slot < 11; slot++) {
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -2.8 : 2.8;
    const dist = finishDistance - 8 - row * 8.5 - (slot % 2 === 1 ? 3.2 : 0);
    const gp = getPoseAtDistance(dist, col);

    const box = new THREE.Group();
    box.position.set(gp.position.x, 0.014, gp.position.z);
    box.rotation.y = gp.yawRad;

    const frontBar = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.14), gridLineMat);
    frontBar.rotation.x = -Math.PI / 2;
    frontBar.position.z = 2.7;
    box.add(frontBar);

    for (const side of [-1, 1]) {
      const sideBar = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.4), gridLineMat);
      sideBar.rotation.x = -Math.PI / 2;
      sideBar.position.set(side * 1.0, 0, 2.0);
      box.add(sideBar);
    }
    group.add(box);
  }

  // 5. Overhead Start/Finish Gantry + 5 Sequential Red Starting Light Pods
  const gantry = new THREE.Group();
  gantry.position.set(finishPose.position.x, 0, finishPose.position.z);
  gantry.rotation.y = finishPose.yawRad;
  group.add(gantry);

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    metalness: 0.8,
    roughness: 0.3
  });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 8.2, 1.1), steelMat);
    pillar.position.set(side * (halfW + 1.4), 4.1, 0);
    pillar.castShadow = true;
    gantry.add(pillar);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(trackWidth + 4, 1.4, 1.5), steelMat);
  bridge.position.set(0, 7.6, 0);
  bridge.castShadow = true;
  gantry.add(bridge);

  // Red motorsport trim band on gantry (no random text)
  const trimBand = new THREE.Mesh(
    new THREE.BoxGeometry(trackWidth + 3.6, 0.25, 1.56),
    new THREE.MeshStandardMaterial({ color: '#E10600', emissive: '#E10600', emissiveIntensity: 0.3 })
  );
  trimBand.position.set(0, 8.2, 0);
  gantry.add(trimBand);

  const startLightMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 5; i++) {
    const pod = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.15, 0.45),
      new THREE.MeshStandardMaterial({ color: '#090B0E', roughness: 0.4, metalness: 0.6 })
    );
    const xPos = (i - 2) * 1.35;
    pod.position.set(xPos, 6.2, 0.3);
    gantry.add(pod);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#3A0A0A',
      emissive: '#FF0000',
      emissiveIntensity: 0.05,
      roughness: 0.2
    });
    startLightMats.push(bulbMat);

    for (const rowY of [0.24, -0.24]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), bulbMat);
      bulb.position.set(xPos, 6.2 + rowY, 0.52);
      gantry.add(bulb);
      const bulbBack = bulb.clone();
      bulbBack.position.z = 0.08;
      gantry.add(bulbBack);
    }
  }

  // Animated 3D Checkered Flag mounted at Finish Gantry
  const flagGeo = new THREE.PlaneGeometry(3.2, 1.9, 14, 8);
  const flagMat = new THREE.MeshStandardMaterial({
    map: checkerTex,
    side: THREE.DoubleSide,
    roughness: 0.6
  });
  const checkeredFlag = new THREE.Mesh(flagGeo, flagMat);
  checkeredFlag.position.set(halfW - 0.6, 5.4, 0.4);
  checkeredFlag.visible = false;
  gantry.add(checkeredFlag);
  const flagOrigZ = Float32Array.from(
    (flagGeo.attributes.position as THREE.BufferAttribute).array
  );

  // 6. Pit Building Complex & Main Grandstand + Instanced Spectators
  const pitBuilding = new THREE.Group();
  pitBuilding.position.set(16.5, 0, -20);
  group.add(pitBuilding);

  const pitWall = new THREE.Mesh(
    new THREE.BoxGeometry(9.5, 9.2, 118),
    new THREE.MeshStandardMaterial({ color: '#141820', metalness: 0.6, roughness: 0.42 })
  );
  pitWall.position.set(0, 4.6, 0);
  pitWall.castShadow = true;
  pitWall.receiveShadow = true;
  pitBuilding.add(pitWall);

  // Subtle architectural glass garage bays + red roof fascia (no blown-out bloom)
  const roofFascia = new THREE.Mesh(
    new THREE.BoxGeometry(9.9, 0.45, 118),
    new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.4 })
  );
  roofFascia.position.set(0, 9.1, 0);
  pitBuilding.add(roofFascia);

  const bayGlassMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    metalness: 0.85,
    roughness: 0.15,
    emissive: '#F59E0B',
    emissiveIntensity: 0.18
  });
  const bayStripMat = new THREE.MeshStandardMaterial({
    color: '#FDE68A',
    emissive: '#FBBF24',
    emissiveIntensity: 0.55
  });
  for (let b = -48; b <= 48; b += 12) {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 8.2), bayGlassMat);
    bay.position.set(-4.78, 1.7, b);
    pitBuilding.add(bay);

    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 8.2), bayStripMat);
    lightBar.position.set(-4.78, 3.4, b);
    pitBuilding.add(lightBar);

    const upperWin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 9.4), bayGlassMat);
    upperWin.position.set(-4.78, 6.2, b);
    pitBuilding.add(upperWin);
  }

  // Grandstands on Left Side of Main Straight & Victory Zone
  const standGeo = new THREE.BoxGeometry(8.5, 0.9, 130);
  const standMat = new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.75 });
  for (let tier = 0; tier < 5; tier++) {
    const step = new THREE.Mesh(standGeo, standMat);
    step.position.set(-14.2 - tier * 1.9, 0.65 + tier * 0.95, 22);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  }

  // Instanced 3D Spectators filling the grandstand
  const specCount = 650;
  const specGeo = new THREE.CapsuleGeometry(0.22, 0.45, 4, 8);
  const specMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const spectators = new THREE.InstancedMesh(specGeo, specMat, specCount);
  const specBase: Array<{ x: number; y: number; z: number; phase: number }> = [];
  const dummy = new THREE.Object3D();
  const shirtColors = ['#E10600', '#F8FAFC', '#38BDF8', '#FACC15', '#22C55E', '#94A3B8'];

  for (let i = 0; i < specCount; i++) {
    const tier = i % 5;
    const z = -38 + ((i * 1.93) % 120);
    const x = -11.4 - tier * 1.9 + ((i % 3) - 1) * 0.35;
    const y = 1.45 + tier * 0.95;
    specBase.push({ x, y, z, phase: i * 0.73 });
    dummy.position.set(x, y, z);
    dummy.updateMatrix();
    spectators.setMatrixAt(i, dummy.matrix);
    spectators.setColorAt(i, new THREE.Color(shirtColors[i % shirtColors.length]));
  }
  spectators.instanceMatrix.needsUpdate = true;
  if (spectators.instanceColor) spectators.instanceColor.needsUpdate = true;
  group.add(spectators);

  // 7. Stadium Floodlight Towers with Soft-Fading Volumetric Beams
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 128;
  const bctx = beamCanvas.getContext('2d')!;
  const bgrad = bctx.createLinearGradient(0, 0, 0, 128);
  bgrad.addColorStop(0, 'rgba(255, 246, 214, 0.55)');
  bgrad.addColorStop(0.65, 'rgba(255, 246, 214, 0.12)');
  bgrad.addColorStop(1, 'rgba(255, 246, 214, 0)');
  bctx.fillStyle = bgrad;
  bctx.fillRect(0, 0, 64, 128);
  const beamTex = new THREE.CanvasTexture(beamCanvas);

  const floodSpots: THREE.SpotLight[] = [];
  const beamMats: THREE.MeshBasicMaterial[] = [];
  const towerPositions = [
    [-26, 22],
    [-26, 75],
    [22, 55],
    [22, 105]
  ];

  for (const [tx, tz] of towerPositions) {
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 22, 10),
      steelMat
    );
    mast.position.set(tx, 11, tz);
    mast.castShadow = true;
    group.add(mast);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.0, 0.6),
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#FFFBEB',
        emissiveIntensity: 1.6
      })
    );
    head.position.set(tx, 22, tz);
    head.lookAt(0, 0, tz);
    group.add(head);

    const spot = new THREE.SpotLight('#FFF7E0', 120, 95, Math.PI / 4, 0.55, 1.3);
    spot.position.set(tx, 21.8, tz);
    spot.target.position.set(0, 0, tz);
    group.add(spot, spot.target);
    floodSpots.push(spot);

    // Real SpotLight illumination from each stadium tower (clean sky without polygon cones)
    const beamMat = new THREE.MeshBasicMaterial({ visible: false });
    beamMats.push(beamMat);
  }

  return {
    group,
    trackLength,
    finishDistance,
    getPoseAtDistance,
    setStartLights(litCount: number) {
      for (let i = 0; i < startLightMats.length; i++) {
        startLightMats[i].emissiveIntensity = i < litCount ? 5.5 : 0.05;
      }
    },
    setCheckeredFlagWave(timeSec: number, active: boolean) {
      checkeredFlag.visible = active;
      if (!active) return;
      const pos = flagGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const ox = flagOrigZ[i * 3];
        const oy = flagOrigZ[i * 3 + 1];
        const wave = Math.sin(ox * 2.2 - timeSec * 12) * 0.22 * ((ox + 1.6) / 3.2);
        pos.setZ(i, wave);
        pos.setY(i, oy + Math.cos(ox * 1.5 - timeSec * 9) * 0.06);
      }
      pos.needsUpdate = true;
      flagGeo.computeVertexNormals();
    },
    setCrowdCheering(timeSec: number, excitement: number) {
      if (excitement <= 0.01) return;
      for (let i = 0; i < specCount; i++) {
        const b = specBase[i];
        const jump = Math.abs(Math.sin(timeSec * 8 + b.phase)) * 0.35 * excitement;
        dummy.position.set(b.x, b.y + jump, b.z);
        dummy.updateMatrix();
        spectators.setMatrixAt(i, dummy.matrix);
      }
      spectators.instanceMatrix.needsUpdate = true;
    },
    setStadiumFloodlights(intensity: number) {
      for (const s of floodSpots) s.intensity = 90 + intensity * 190;
      for (const b of beamMats) b.opacity = 0.015 + intensity * 0.03;
    }
  };
}
