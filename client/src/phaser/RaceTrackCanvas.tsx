import React, { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { getCityById, type CityConfig, type CityId, type RacerPublicState } from '@formula-typing/shared';
import { drawFormulaCarToContext } from '../car/CarRenderer';

interface RaceTrackCanvasProps {
  cityId: CityId;
  racers: RacerPublicState[];
  localPlayerId: string;
  targetDistance: number;
  status: 'waiting' | 'countdown' | 'racing' | 'finished';
}

interface CarSpriteNode {
  container: Phaser.GameObjects.Container;
  canvasTex: Phaser.Textures.CanvasTexture;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  posBadge: Phaser.GameObjects.Text;
  wheelAngle: number;
  visualDistance: number;
  lastStyleKey: string;
}

class FormulaTrackScene extends Phaser.Scene {
  private city: CityConfig;
  private localPlayerId: string;
  private targetDistance: number;
  private latestRacers: RacerPublicState[] = [];
  private raceStatus: 'waiting' | 'countdown' | 'racing' | 'finished' = 'waiting';

  private carNodes = new Map<string, CarSpriteNode>();
  private worldScrollX = 0;
  private cameraFocusDist = 0;

  // Parallax layers
  private skyBg!: Phaser.GameObjects.Graphics;
  private skylineLayer!: Phaser.GameObjects.TileSprite;
  private sceneryLayer!: Phaser.GameObjects.TileSprite;
  private kerbTop!: Phaser.GameObjects.TileSprite;
  private kerbBottom!: Phaser.GameObjects.TileSprite;
  private laneLines: Phaser.GameObjects.TileSprite[] = [];
  private finishGantry!: Phaser.GameObjects.Container;
  private weatherParticles: Array<{ x: number; y: number; vx: number; vy: number; len: number }> = [];
  private weatherGfx!: Phaser.GameObjects.Graphics;
  private speedLinesGfx!: Phaser.GameObjects.Graphics;
  private markerLabels: Array<{ dist: number; obj: Phaser.GameObjects.Text }> = [];

  private readonly pxPerMeter = 12;

  constructor(
    cityId: CityId,
    localPlayerId: string,
    targetDistance: number,
    initialRacers: RacerPublicState[]
  ) {
    super('FormulaTrackScene');
    this.city = getCityById(cityId);
    this.localPlayerId = localPlayerId;
    this.targetDistance = targetDistance;
    this.latestRacers = initialRacers;
  }

  public syncExternalState(
    cityId: CityId,
    racers: RacerPublicState[],
    localPlayerId: string,
    targetDistance: number,
    status: 'waiting' | 'countdown' | 'racing' | 'finished'
  ) {
    this.latestRacers = racers;
    this.localPlayerId = localPlayerId;
    this.targetDistance = targetDistance;
    this.raceStatus = status;
    if (this.city.id !== cityId) {
      this.city = getCityById(cityId);
    }
  }

  create() {
    const w = this.scale.width;
    const h = this.scale.height;

    this.createSkyAndAtmosphere(w, h);
    this.createCitySkylineTexture(w, h);
    this.createSceneryTexture(w, h);
    this.createRoadAndKerbs(w, h);
    this.createFinishGantry(h);
    this.createWeather(w, h);

    this.speedLinesGfx = this.add.graphics().setDepth(30);
    this.syncCars(0.016);
  }

  private hexToNum(hex: string): number {
    return parseInt(hex.replace('#', ''), 16);
  }

  private createSkyAndAtmosphere(w: number, h: number) {
    const texKey = `sky-${this.city.id}-${w}x${h}`;
    if (!this.textures.exists(texKey)) {
      const ct = this.textures.createCanvas(texKey, w, h);
      if (ct) {
        const ctx = ct.getContext();
        const grad = ctx.createLinearGradient(0, 0, 0, h * 0.56);
        grad.addColorStop(0, this.city.theme.skyTop);
        grad.addColorStop(0.75, this.city.theme.skyBottom);
        grad.addColorStop(1, this.city.theme.horizonGlow);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h * 0.56);

        // Horizon sun / glow orb
        const orb = ctx.createRadialGradient(w * 0.72, h * 0.36, 12, w * 0.72, h * 0.36, 180);
        orb.addColorStop(0, `${this.city.theme.horizonGlow}66`);
        orb.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = orb;
        ctx.fillRect(0, 0, w, h * 0.56);

        ct.refresh();
      }
    }
    this.add.image(w / 2, h / 2, texKey).setDepth(0);
    this.skyBg = this.add.graphics().setDepth(1);
  }

  private createCitySkylineTexture(w: number, h: number) {
    const texKey = `skyline-${this.city.id}`;
    if (!this.textures.exists(texKey)) {
      const tw = 640;
      const th = 140;
      const ct = this.textures.createCanvas(texKey, tw, th);
      if (ct) {
        const ctx = ct.getContext();
        ctx.fillStyle = this.city.theme.skylineColor;
        const buildings = [48, 86, 62, 114, 70, 95, 52, 124, 68, 88, 56, 102];
        let x = 0;
        buildings.forEach((bh, idx) => {
          const bw = 48 + (idx % 3) * 10;
          ctx.fillRect(x, th - bh, bw - 3, bh);
          // Lit windows
          ctx.fillStyle = idx % 2 === 0 ? `${this.city.theme.skylineAccent}88` : 'rgba(255,255,255,0.22)';
          for (let wy = th - bh + 10; wy < th - 12; wy += 12) {
            for (let wx = x + 6; wx < x + bw - 10; wx += 9) {
              if ((wx + wy) % 3 !== 0) {
                ctx.fillRect(wx, wy, 4, 5);
              }
            }
          }
          ctx.fillStyle = this.city.theme.skylineColor;
          x += bw;
        });
        ct.refresh();
      }
    }

    this.skylineLayer = this.add
      .tileSprite(w / 2, h * 0.36, w, 140, texKey)
      .setDepth(2)
      .setAlpha(0.92);
  }

  private createSceneryTexture(w: number, h: number) {
    const texKey = `scenery-${this.city.id}`;
    if (!this.textures.exists(texKey)) {
      const tw = 320;
      const th = 90;
      const ct = this.textures.createCanvas(texKey, tw, th);
      if (ct) {
        const ctx = ct.getContext();
        const style = this.city.theme.sceneryStyle;

        // Trackside grandstands & catch fence
        ctx.fillStyle = '#0F131B';
        ctx.fillRect(0, th - 26, tw, 26);
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, th - 26);
        ctx.lineTo(tw, th - 26);
        ctx.stroke();

        // City-specific trackside props
        for (let px = 30; px < tw; px += 95) {
          if (style === 'palms') {
            ctx.strokeStyle = '#1B221E';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(px, th - 24);
            ctx.quadraticCurveTo(px + 6, th - 55, px + 3, th - 74);
            ctx.stroke();
            ctx.fillStyle = '#15803D';
            for (let a = -2; a <= 2; a++) {
              ctx.beginPath();
              ctx.ellipse(px + 3 + a * 9, th - 72 + Math.abs(a) * 3, 12, 3.5, a * 0.35, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            // Floodlight gantry mast
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(px, th - 24);
            ctx.lineTo(px, th - 78);
            ctx.lineTo(px + 18, th - 78);
            ctx.stroke();
            ctx.fillStyle = this.city.theme.skylineAccent;
            ctx.fillRect(px + 8, th - 80, 14, 5);
            const glow = ctx.createRadialGradient(px + 15, th - 76, 2, px + 15, th - 76, 28);
            glow.addColorStop(0, `${this.city.theme.skylineAccent}66`);
            glow.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = glow;
            ctx.fillRect(px - 15, th - 104, 60, 56);
          }
        }
        ct.refresh();
      }
    }

    this.sceneryLayer = this.add.tileSprite(w / 2, h * 0.44, w, 90, texKey).setDepth(3);
  }

  private createRoadAndKerbs(w: number, h: number) {
    const roadTop = h * 0.5;
    const roadHeight = h * 0.5;

    // Asphalt surface
    const roadGfx = this.add.graphics().setDepth(4);
    roadGfx.fillStyle(this.hexToNum(this.city.theme.trackAsphalt), 1);
    roadGfx.fillRect(0, roadTop, w, roadHeight);

    // Subtle track texture gradient
    roadGfx.fillGradientStyle(0x000000, 0x000000, 0x1e293b, 0x1e293b, 0.25, 0.25, 0.05, 0.05);
    roadGfx.fillRect(0, roadTop, w, roadHeight);

    // Kerb tile texture
    const kerbKey = `kerb-${this.city.id}`;
    if (!this.textures.exists(kerbKey)) {
      const ct = this.textures.createCanvas(kerbKey, 64, 12);
      if (ct) {
        const ctx = ct.getContext();
        ctx.fillStyle = this.city.theme.kerbPrimary;
        ctx.fillRect(0, 0, 32, 12);
        ctx.fillStyle = this.city.theme.kerbSecondary;
        ctx.fillRect(32, 0, 32, 12);
        ct.refresh();
      }
    }

    this.kerbTop = this.add.tileSprite(w / 2, roadTop + 6, w, 12, kerbKey).setDepth(5);
    this.kerbBottom = this.add.tileSprite(w / 2, h - 6, w, 12, kerbKey).setDepth(5);

    // Dashed lane divider texture
    const dashKey = `dash-${this.city.id}`;
    if (!this.textures.exists(dashKey)) {
      const ct = this.textures.createCanvas(dashKey, 72, 4);
      if (ct) {
        const ctx = ct.getContext();
        ctx.fillStyle = `${this.city.theme.trackLaneLine}55`;
        ctx.fillRect(0, 1, 34, 2);
        ct.refresh();
      }
    }

    const laneAreaHeight = roadHeight - 28;
    const laneCount = 4;
    for (let i = 1; i < laneCount; i++) {
      const ly = roadTop + 14 + (laneAreaHeight / laneCount) * i;
      const line = this.add.tileSprite(w / 2, ly, w, 4, dashKey).setDepth(5);
      this.laneLines.push(line);
    }

    // Distance marker labels on tarmac
    for (let d = 200; d < 2000; d += 250) {
      const lbl = this.add
        .text(-999, roadTop + 20, `${d}M`, {
          fontFamily: 'Orbitron, sans-serif',
          fontSize: '11px',
          color: '#64748B'
        })
        .setDepth(6);
      this.markerLabels.push({ dist: d, obj: lbl });
    }
  }

  private createFinishGantry(h: number) {
    const roadTop = h * 0.5;
    const container = this.add.container(-999, roadTop).setDepth(8);

    // Checkered finish line across asphalt
    const checker = this.add.graphics();
    const rows = Math.ceil((h * 0.5) / 10);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 3; c++) {
        checker.fillStyle((r + c) % 2 === 0 ? 0xffffff : 0x111827, 0.9);
        checker.fillRect(c * 10, r * 10, 10, 10);
      }
    }
    container.add(checker);

    // Gantry banner above track
    const banner = this.add.graphics();
    banner.fillStyle(0xe10600, 1);
    banner.fillRect(-10, -44, 52, 26);
    banner.fillStyle(0x111827, 1);
    banner.fillRect(-6, -18, 6, 18);
    banner.fillRect(32, -18, 6, 18);
    container.add(banner);

    const text = this.add.text(16, -37, 'FINISH', {
      fontFamily: 'Orbitron, sans-serif',
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#FFFFFF'
    }).setOrigin(0.5, 0);
    container.add(text);

    this.finishGantry = container;
  }

  private createWeather(w: number, h: number) {
    this.weatherGfx = this.add.graphics().setDepth(28);
    const fx = this.city.theme.weatherEffect;
    const count = fx === 'rain' || fx === 'storm' ? 70 : fx === 'dust' || fx === 'sparkle' ? 35 : 0;
    for (let i = 0; i < count; i++) {
      this.weatherParticles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: fx === 'rain' || fx === 'storm' ? -220 - Math.random() * 120 : -45 - Math.random() * 40,
        vy: fx === 'rain' || fx === 'storm' ? 420 + Math.random() * 180 : 12 - Math.random() * 24,
        len: fx === 'rain' || fx === 'storm' ? 14 : 2.5
      });
    }
  }

  private getOrCreateCarNode(racer: RacerPublicState): CarSpriteNode {
    const existing = this.carNodes.get(racer.playerId);
    const styleKey = `${racer.car.bodyId}-${racer.car.primaryColor}-${racer.car.secondaryColor}-${racer.car.accentColor}-${racer.car.paintScheme}-${racer.car.decal}`;
    if (existing) {
      existing.lastStyleKey = styleKey;
      return existing;
    }

    const texKey = `car-${racer.playerId}-${Date.now()}`;
    const canvasTex = this.textures.createCanvas(texKey, 240, 84)!;
    drawFormulaCarToContext(canvasTex.getContext(), racer.car, {
      width: 240,
      height: 84,
      wheelAngleRad: 0,
      boostActive: racer.boostActive
    });
    canvasTex.refresh();

    const isLocal = racer.playerId === this.localPlayerId;
    const sprite = this.add.image(0, 0, texKey).setScale(0.64).setDepth(15);

    const label = this.add
      .text(0, -34, `${isLocal ? '★ ' : ''}${racer.displayName}`, {
        fontFamily: 'Rajdhani, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: isLocal ? '#00E5FF' : '#E2E8F0',
        backgroundColor: 'rgba(11,13,16,0.75)',
        padding: { x: 6, y: 2 }
      })
      .setOrigin(0.5, 0.5);

    const posBadge = this.add
      .text(-72, -16, `P${racer.position}`, {
        fontFamily: 'Orbitron, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#FFFFFF',
        backgroundColor: isLocal ? '#E10600' : '#334155',
        padding: { x: 4, y: 1 }
      })
      .setOrigin(0.5, 0.5);

    const container = this.add.container(140, 240, [sprite, label, posBadge]).setDepth(isLocal ? 20 : 14);

    const node: CarSpriteNode = {
      container,
      canvasTex,
      sprite,
      label,
      posBadge,
      wheelAngle: 0,
      visualDistance: racer.distance,
      lastStyleKey: styleKey
    };
    this.carNodes.set(racer.playerId, node);
    return node;
  }

  private syncCars(dtSec: number) {
    const w = this.scale.width;
    const h = this.scale.height;
    const roadTop = h * 0.5 + 16;
    const roadUsable = h * 0.5 - 32;

    const activeIds = new Set(this.latestRacers.map((r) => r.playerId));
    for (const [id, node] of this.carNodes.entries()) {
      if (!activeIds.has(id)) {
        node.container.destroy();
        this.textures.remove(node.canvasTex.key);
        this.carNodes.delete(id);
      }
    }

    const totalRacers = Math.max(1, this.latestRacers.length);
    const localRacer = this.latestRacers.find((r) => r.playerId === this.localPlayerId) ?? this.latestRacers[0];
    const targetCamDist = localRacer ? localRacer.distance : 0;
    this.cameraFocusDist += (targetCamDist - this.cameraFocusDist) * Math.min(1, dtSec * 8);

    // Anchor local car around 28% across screen width so rivals ahead & behind remain visible
    const localAnchorX = w * 0.28;
    this.worldScrollX = this.cameraFocusDist * this.pxPerMeter;

    // Scroll parallax layers
    const localSpeed = localRacer?.speed ?? 0;
    this.skylineLayer.tilePositionX = this.worldScrollX * 0.14;
    this.sceneryLayer.tilePositionX = this.worldScrollX * 0.45;
    this.kerbTop.tilePositionX = this.worldScrollX;
    this.kerbBottom.tilePositionX = this.worldScrollX;
    for (const line of this.laneLines) {
      line.tilePositionX = this.worldScrollX;
    }

    // Position distance markers & finish gantry
    for (const m of this.markerLabels) {
      if (m.dist >= this.targetDistance) {
        m.obj.setVisible(false);
        continue;
      }
      const sx = localAnchorX + (m.dist - this.cameraFocusDist) * this.pxPerMeter;
      m.obj.setVisible(sx > -80 && sx < w + 80);
      m.obj.setX(sx);
    }

    const finishX = localAnchorX + (this.targetDistance - this.cameraFocusDist) * this.pxPerMeter;
    this.finishGantry.setPosition(finishX, h * 0.5);

    // Speedlines during boost or high speed
    this.speedLinesGfx.clear();
    if (localRacer && (localRacer.boostActive || localSpeed > 34)) {
      const alpha = localRacer.boostActive ? 0.35 : 0.14;
      this.speedLinesGfx.lineStyle(2, localRacer.boostActive ? 0x00e5ff : 0xffffff, alpha);
      for (let i = 0; i < 10; i++) {
        const y = h * 0.5 + ((i * 37 + Math.floor(this.time.now * 0.3)) % Math.floor(h * 0.48));
        const xStart = ((i * 193 - this.time.now * 1.4) % w + w) % w;
        this.speedLinesGfx.lineBetween(xStart, y, xStart + 70, y);
      }
    }

    // Update each car node
    this.latestRacers.forEach((racer, idx) => {
      const node = this.getOrCreateCarNode(racer);
      node.visualDistance += (racer.distance - node.visualDistance) * Math.min(1, dtSec * 12);
      node.wheelAngle += racer.speed * dtSec * 0.35;

      const slotIndex = racer.lane ?? idx;
      const laneSpacing = roadUsable / Math.max(totalRacers, 2);
      const laneY =
        totalRacers === 1
          ? roadTop + roadUsable * 0.5
          : roadTop + laneSpacing * (slotIndex + 0.5);

      const x = localAnchorX + (node.visualDistance - this.cameraFocusDist) * this.pxPerMeter;
      const vibration = racer.speed > 5 ? Math.sin(this.time.now * 0.04 + idx) * 0.7 : 0;

      node.container.setPosition(x, laneY + vibration);
      node.container.setDepth(racer.playerId === this.localPlayerId ? 22 : 14 + slotIndex);
      node.posBadge.setText(`P${racer.position}`);

      // Redraw spinning wheels / boost exhaust
      const ctx = node.canvasTex.getContext();
      ctx.clearRect(0, 0, 240, 84);
      drawFormulaCarToContext(ctx, racer.car, {
        width: 240,
        height: 84,
        wheelAngleRad: node.wheelAngle,
        boostActive: racer.boostActive
      });
      node.canvasTex.refresh();
    });
  }

  update(_time: number, delta: number) {
    const dtSec = Math.min(0.05, delta / 1000);
    this.syncCars(dtSec);

    // Weather particles
    if (this.weatherParticles.length > 0) {
      const w = this.scale.width;
      const h = this.scale.height;
      const fx = this.city.theme.weatherEffect;
      this.weatherGfx.clear();
      this.weatherGfx.lineStyle(1.4, fx === 'dust' ? 0xfbbf24 : 0xbae6fd, fx === 'dust' ? 0.35 : 0.42);
      for (const p of this.weatherParticles) {
        p.x += p.vx * dtSec;
        p.y += p.vy * dtSec;
        if (p.x < -20) p.x = w + 10;
        if (p.y > h + 20) p.y = -10;
        if (p.y < -20) p.y = h + 10;
        if (fx === 'rain' || fx === 'storm') {
          this.weatherGfx.lineBetween(p.x, p.y, p.x - 4, p.y + p.len);
        } else {
          this.weatherGfx.fillStyle(fx === 'dust' ? 0xfbbf24 : 0xffffff, 0.35);
          this.weatherGfx.fillCircle(p.x, p.y, p.len);
        }
      }
    }
  }
}

export const RaceTrackCanvas: React.FC<RaceTrackCanvasProps> = ({
  cityId,
  racers,
  localPlayerId,
  targetDistance,
  status
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<FormulaTrackScene | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new FormulaTrackScene(cityId, localPlayerId, targetDistance, racers);
    sceneRef.current = scene;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      width: container.clientWidth || 960,
      height: 320,
      backgroundColor: '#0B0D10',
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_HORIZONTALLY
      },
      scene: [scene]
    });
    gameRef.current = game;

    return () => {
      sceneRef.current = null;
      game.destroy(true);
      gameRef.current = null;
    };
    // Recreate scene cleanly if city changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityId]);

  useEffect(() => {
    sceneRef.current?.syncExternalState(cityId, racers, localPlayerId, targetDistance, status);
  }, [cityId, racers, localPlayerId, targetDistance, status]);

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-white/10 bg-[#0B0D10] shadow-2xl">
      {/* Live Track Position Strip */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#12161D]/90 px-4 py-2 text-xs">
        <div className="flex items-center gap-3 overflow-x-auto">
          {racers.map((r) => (
            <div
              key={r.playerId}
              className={`flex items-center gap-1.5 rounded-md px-2 py-0.5 font-semibold ${
                r.playerId === localPlayerId
                  ? 'bg-[#E10600]/25 text-white ring-1 ring-[#E10600]'
                  : 'bg-white/5 text-slate-300'
              }`}
            >
              <span className="font-display text-[11px] text-[#E10600]">P{r.position}</span>
              <span className="truncate max-w-[90px]">{r.displayName}</span>
              <span className="text-slate-400">{Math.round(r.progress)}%</span>
            </div>
          ))}
        </div>
        <span className="hidden sm:inline font-mono-code text-[11px] text-slate-400">
          {getCityById(cityId).circuitName.toUpperCase()}
        </span>
      </div>

      {/* Phaser Canvas Mount */}
      <div ref={containerRef} className="h-[260px] sm:h-[320px] w-full" />
    </div>
  );
};
