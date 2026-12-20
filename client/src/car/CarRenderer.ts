import type { CarCustomization } from '@formula-typing/shared';

export interface RenderCarOptions {
  width?: number;
  height?: number;
  wheelAngleRad?: number;
  boostActive?: boolean;
  includeShadow?: boolean;
}

/**
 * Draws our original 2D Formula-style racing car modeled on the sleek side-profile
 * silhouette (high airbox, sculpted sidepods, louvered rear wing, front wing endplate,
 * and multi-spoke wheels). Shared identically by Phaser track cars and the Garage preview.
 */
export function drawFormulaCarToContext(
  ctx: CanvasRenderingContext2D,
  car: CarCustomization,
  options: RenderCarOptions = {}
): void {
  const width = options.width ?? 240;
  const height = options.height ?? 84;
  const wheelAngle = options.wheelAngleRad ?? 0;
  const boostActive = options.boostActive ?? false;
  const includeShadow = options.includeShadow ?? true;

  ctx.save();
  ctx.scale(width / 240, height / 84);

  // Ground shadow
  if (includeShadow) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(122, 74, 110, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nitro exhaust flame when boost is active
  if (boostActive) {
    const grad = ctx.createLinearGradient(0, 52, 24, 52);
    grad.addColorStop(0, 'rgba(0, 229, 255, 0)');
    grad.addColorStop(0.55, '#00E5FF');
    grad.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(22, 49);
    ctx.lineTo(-10 - Math.random() * 12, 53);
    ctx.lineTo(22, 58);
    ctx.closePath();
    ctx.fill();
  }

  const isApex = car.bodyId === 'apex-aerox';
  const isStratos = car.bodyId === 'stratos-gtr';
  const isHyperion = car.bodyId === 'hyperion-v10';

  // Rear Wing assembly (modeled with horizontal louver slits)
  ctx.fillStyle = car.secondaryColor;
  ctx.beginPath();
  ctx.moveTo(14, 30);
  ctx.lineTo(isApex ? 44 : 40, 30);
  ctx.lineTo(36, 56);
  ctx.lineTo(14, 56);
  ctx.closePath();
  ctx.fill();

  // Rear wing top flap & accent
  ctx.fillStyle = car.primaryColor;
  ctx.fillRect(14, 30, isApex ? 30 : 26, 4.5);

  // Louver slits on rear wing endplate
  ctx.strokeStyle = car.accentColor;
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(22, 37 + i * 2.8);
    ctx.lineTo(34, 37 + i * 2.8);
    ctx.stroke();
  }

  // Main Sculpted Chassis Silhouette (facing right)
  ctx.fillStyle = car.primaryColor;
  ctx.beginPath();
  // Tail & lower diffuser
  ctx.moveTo(20, 58);
  ctx.lineTo(14, 53);
  ctx.lineTo(28, 48);
  // Swept engine cover up to airbox intake
  ctx.quadraticCurveTo(64, 36, 94, 24);
  // Airbox / roll hoop peak (variants differ slightly in fin profile)
  if (isStratos || isHyperion) {
    ctx.lineTo(104, 21);
    ctx.lineTo(103, 35);
  } else {
    ctx.lineTo(102, 23);
    ctx.lineTo(100, 36);
  }
  // Cockpit opening & halo lip
  ctx.quadraticCurveTo(114, 41, 130, 42);
  // Sleek front nose curve down to nose tip
  ctx.quadraticCurveTo(175, 43, 218, 56);
  // Front nose underside & floor plank
  ctx.lineTo(222, 62);
  ctx.lineTo(164, 63);
  ctx.lineTo(154, 62);
  ctx.lineTo(62, 62);
  ctx.closePath();
  ctx.fill();

  // Paint scheme overlays clipped to body silhouette
  ctx.save();
  ctx.clip();

  if (car.paintScheme === 'two-tone') {
    ctx.fillStyle = car.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(15, 52);
    ctx.lineTo(136, 52);
    ctx.lineTo(158, 65);
    ctx.lineTo(15, 65);
    ctx.closePath();
    ctx.fill();
  } else if (car.paintScheme === 'stripe') {
    ctx.fillStyle = car.accentColor;
    ctx.beginPath();
    ctx.moveTo(35, 47);
    ctx.lineTo(212, 55);
    ctx.lineTo(212, 58.5);
    ctx.lineTo(35, 51.5);
    ctx.closePath();
    ctx.fill();
  } else if (car.paintScheme === 'carbon-split') {
    ctx.fillStyle = '#14171F';
    ctx.fillRect(0, 50, 128, 20);
    ctx.fillStyle = car.secondaryColor;
    ctx.fillRect(128, 48, 100, 20);
  } else if (car.paintScheme === 'chevron') {
    ctx.fillStyle = car.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(76, 30);
    ctx.lineTo(126, 65);
    ctx.lineTo(102, 65);
    ctx.lineTo(54, 30);
    ctx.closePath();
    ctx.fill();
  }

  // Body specular aero contour lines (matching uploaded reference linework)
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(52, 49);
  ctx.quadraticCurveTo(96, 40, 134, 46);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(116, 59);
  ctx.quadraticCurveTo(132, 54, 152, 55);
  ctx.stroke();

  ctx.restore();

  // Sidepod intake radiator box
  ctx.fillStyle = '#0D1017';
  ctx.strokeStyle = car.accentColor;
  ctx.lineWidth = 1;
  ctx.fillRect(116, 44, 7, 15);
  ctx.strokeRect(116, 44, 7, 15);

  // Driver Helmet & Mirror
  ctx.fillStyle = car.accentColor;
  ctx.beginPath();
  ctx.arc(109, 36.5, 4.3, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#0B0D10';
  ctx.fillRect(109, 34.5, 4.2, 2);

  // Wing mirror stalk
  ctx.fillStyle = car.secondaryColor;
  ctx.fillRect(129, 39, 5, 2.5);

  // Front Aero Wing Endplate
  ctx.fillStyle = car.secondaryColor;
  ctx.beginPath();
  ctx.roundRect(198, 56, 26, 9, 2);
  ctx.fill();
  ctx.strokeStyle = car.accentColor;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(201, 58, 21, 5.5);

  // Hyperion extra shark-fin / aero element
  if (isHyperion || isStratos) {
    ctx.fillStyle = car.accentColor;
    ctx.beginPath();
    ctx.moveTo(164, 44);
    ctx.lineTo(168, 39);
    ctx.lineTo(171, 45);
    ctx.closePath();
    ctx.fill();
  }

  // Decal Rendering on Engine Cover / Sidepod
  ctx.save();
  if (car.decal === 'number') {
    ctx.fillStyle = car.accentColor;
    ctx.font = 'bold 11px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(car.raceNumber || 7), 85, 48);
  } else if (car.decal === 'lightning') {
    ctx.fillStyle = car.accentColor;
    ctx.beginPath();
    ctx.moveTo(86, 36);
    ctx.lineTo(79, 44);
    ctx.lineTo(84, 44);
    ctx.lineTo(80, 52);
    ctx.lineTo(90, 42);
    ctx.lineTo(85, 42);
    ctx.closePath();
    ctx.fill();
  } else if (car.decal === 'star') {
    ctx.fillStyle = car.accentColor;
    drawStar(ctx, 84, 44, 5, 6.5, 3);
    ctx.fill();
  } else if (car.decal === 'wing-crest') {
    ctx.strokeStyle = car.accentColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(74, 47);
    ctx.lineTo(92, 41);
    ctx.moveTo(76, 50);
    ctx.lineTo(90, 46);
    ctx.stroke();
  }
  ctx.restore();

  // Rear & Front Multi-Spoke Wheels
  drawWheel(ctx, 48, 59, 15.5, car.wheelColor, wheelAngle);
  drawWheel(ctx, 180, 60, 14.5, car.wheelColor, wheelAngle);

  ctx.restore();
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rimColor: string,
  angle: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer rubber tyre
  ctx.fillStyle = '#111318';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Tyre sidewall ring
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 2.3, 0, Math.PI * 2);
  ctx.stroke();

  // Alloy rim outer ring
  ctx.fillStyle = '#1E2430';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  // Rotating 7-spoke star rim
  ctx.rotate(angle);
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1.5;
  const spokes = 7;
  for (let i = 0; i < spokes; i++) {
    const a = (i * Math.PI * 2) / spokes;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * radius * 0.56, Math.sin(a) * radius * 0.56);
    ctx.stroke();
  }

  // Center wheel nut
  ctx.fillStyle = '#E10600';
  ctx.beginPath();
  ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number
): void {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.lineTo(cx, cy - outerRadius);
  ctx.closePath();
}

export function renderCarToDataUrl(car: CarCustomization, boostActive = false): string {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawFormulaCarToContext(ctx, car, { width: 240, height: 84, boostActive });
  }
  return canvas.toDataURL('image/png');
}
