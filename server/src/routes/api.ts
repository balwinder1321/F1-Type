import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  CAR_BODIES,
  CITIES,
  getCityById,
  getUpgradeCost,
  UPGRADE_SPECS,
  type CarBodyId,
  type CityId,
  type LeaderboardEntry,
  type PlayerProfile
} from '@formula-typing/shared';
import { createGuestIdentity, verifyGoogleOrFirebaseToken } from '../auth/firebase.js';
import {
  clearSessionCookie,
  getPlayerIdFromRequestCookies,
  setSessionCookie
} from '../auth/session.js';
import { config } from '../config.js';
import type { PlayerRepository } from '../db/repository.js';
import type { RoomManager } from '../game/RoomManager.js';
import type { RedisCoordinator } from '../scaling/redisCoordinator.js';

interface AuthedRequest extends Request {
  player?: PlayerProfile;
}

const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

const carSchema = z.object({
  bodyId: z.enum(['veloce-mk1', 'apex-aerox', 'stratos-gtr', 'hyperion-v10']),
  primaryColor: hexColorSchema,
  secondaryColor: hexColorSchema,
  accentColor: hexColorSchema,
  wheelColor: hexColorSchema,
  paintScheme: z.enum(['solid', 'stripe', 'two-tone', 'carbon-split', 'chevron']),
  decal: z.enum(['none', 'number', 'lightning', 'star', 'wing-crest']),
  raceNumber: z.number().int().min(1).max(99)
});

const displayNameSchema = z
  .string()
  .trim()
  .min(2)
  .max(18)
  .regex(/^[a-zA-Z0-9 _-]+$/, 'Only letters, numbers, spaces, _ and - allowed');

export function createApiRouter(
  repo: PlayerRepository,
  roomManager: RoomManager,
  coordinator: RedisCoordinator
): express.Router {
  const router = express.Router();

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 35,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts. Please wait 15 minutes.' }
  });

  const mutationLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 90,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down.' }
  });

  const readLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Read rate limit exceeded.' }
  });

  let leaderboardCache: { data: LeaderboardEntry[]; expiresAt: number } | null = null;

  async function requirePlayer(req: AuthedRequest, res: Response, next: NextFunction) {
    try {
      const playerId = getPlayerIdFromRequestCookies(req);
      if (!playerId) {
        res.status(401).json({ error: 'Authentication required. Please sign in.' });
        return;
      }

      const player = await repo.getById(playerId);
      if (!player) {
        clearSessionCookie(res);
        res.status(401).json({ error: 'Session expired. Please sign in again.' });
        return;
      }

      req.player = player;
      next();
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Unauthorized'
      });
    }
  }

  router.get('/health', readLimiter, (_req, res) => {
    res.json({
      status: 'ok',
      nodeId: config.nodeId,
      dbMode: repo.mode,
      scalingMode: coordinator.mode,
      openRouterEnabled: Boolean(config.openRouter.apiKey),
      ...roomManager.getStats()
    });
  });

  // Restore existing device session from HttpOnly cookie (returns 200 even if unauthenticated to avoid console 401 noise)
  router.get('/auth/me', readLimiter, async (req, res) => {
    try {
      const playerId = getPlayerIdFromRequestCookies(req);
      if (!playerId) {
        res.json({ authenticated: false, player: null });
        return;
      }
      const player = await repo.getById(playerId);
      if (!player) {
        clearSessionCookie(res);
        res.json({ authenticated: false, player: null });
        return;
      }
      // Refresh sliding session cookie
      setSessionCookie(res, player.id);
      res.json({ authenticated: true, player });
    } catch {
      res.json({ authenticated: false, player: null });
    }
  });

  // Email + Password Registration
  router.post('/auth/register', authLimiter, async (req, res) => {
    try {
      const parsed = z
        .object({
          email: z.string().trim().email('Enter a valid email address'),
          password: z.string().min(8, 'Password must be at least 8 characters').max(128),
          displayName: displayNameSchema
        })
        .parse(req.body ?? {});

      const profile = await repo.registerWithCredentials(
        parsed.email,
        parsed.password,
        parsed.displayName
      );
      setSessionCookie(res, profile.id);
      res.status(201).json({ player: profile });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed' });
    }
  });

  // Email + Password Login
  router.post('/auth/login', authLimiter, async (req, res) => {
    try {
      const parsed = z
        .object({
          email: z.string().trim().email(),
          password: z.string().min(1).max(128)
        })
        .parse(req.body ?? {});

      const profile = await repo.loginWithCredentials(parsed.email, parsed.password);
      setSessionCookie(res, profile.id);
      res.json({ player: profile });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Invalid credentials' });
    }
  });

  // Google / Firebase Login
  router.post('/auth/google', authLimiter, async (req, res) => {
    try {
      const parsed = z.object({ idToken: z.string().min(20) }).parse(req.body ?? {});
      const verified = await verifyGoogleOrFirebaseToken(parsed.idToken);
      const profile = await repo.findOrCreateByFirebaseUid(
        verified.firebaseUid,
        verified.suggestedDisplayName,
        false
      );
      setSessionCookie(res, profile.id);
      res.json({ player: profile });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Google Sign-In failed' });
    }
  });

  // Optional Guest Alias Login (only when ALLOW_DEV_GUEST_AUTH=true)
  router.post('/auth/guest', authLimiter, async (req, res) => {
    try {
      const parsed = z.object({ guestName: displayNameSchema.optional() }).parse(req.body ?? {});
      const identity = createGuestIdentity(parsed.guestName);
      const profile = await repo.findOrCreateByFirebaseUid(
        identity.firebaseUid,
        identity.suggestedDisplayName,
        true
      );
      setSessionCookie(res, profile.id);
      res.json({ player: profile });
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Guest login disabled' });
    }
  });

  router.post('/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.get('/profile/me', readLimiter, requirePlayer, (req: AuthedRequest, res) => {
    res.json({ player: req.player });
  });

  router.patch('/profile/display-name', mutationLimiter, requirePlayer, async (req: AuthedRequest, res) => {
    try {
      const parsed = z.object({ displayName: displayNameSchema }).parse(req.body);
      const updated = await repo.updateDisplayName(req.player!.id, parsed.displayName);
      leaderboardCache = null;
      res.json({ player: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid display name' });
    }
  });

  router.patch('/profile/car', mutationLimiter, requirePlayer, async (req: AuthedRequest, res) => {
    try {
      const parsed = carSchema.parse(req.body);
      if (!req.player!.unlockedBodies.includes(parsed.bodyId)) {
        res.status(403).json({ error: 'You have not unlocked this chassis yet.' });
        return;
      }
      const updated = await repo.updateCar(req.player!.id, parsed);
      leaderboardCache = null;
      res.json({ player: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid car design' });
    }
  });

  router.post('/profile/unlock-body', mutationLimiter, requirePlayer, async (req: AuthedRequest, res) => {
    try {
      const parsed = z
        .object({
          bodyId: z.enum(['veloce-mk1', 'apex-aerox', 'stratos-gtr', 'hyperion-v10'])
        })
        .parse(req.body);
      const player = req.player!;
      if (player.unlockedBodies.includes(parsed.bodyId as CarBodyId)) {
        res.json({ player });
        return;
      }
      const spec = CAR_BODIES.find((b) => b.id === parsed.bodyId);
      if (!spec) {
        res.status(404).json({ error: 'Unknown chassis' });
        return;
      }
      if (player.coins < spec.unlockCost) {
        res.status(400).json({ error: `Need ${spec.unlockCost} coins to unlock ${spec.name}.` });
        return;
      }
      const updated = await repo.unlockCarBody(
        player.id,
        parsed.bodyId as CarBodyId,
        player.coins - spec.unlockCost
      );
      res.json({ player: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to unlock chassis' });
    }
  });

  router.post('/profile/upgrade', mutationLimiter, requirePlayer, async (req: AuthedRequest, res) => {
    try {
      const parsed = z
        .object({
          stat: z.enum(['engine', 'turbo', 'tyres', 'gearbox'])
        })
        .parse(req.body);
      const player = req.player!;
      const currentLevel = player.upgrades[parsed.stat];
      const spec = UPGRADE_SPECS.find((s) => s.key === parsed.stat)!;
      if (currentLevel >= spec.maxLevel) {
        res.status(400).json({ error: `${spec.label} is already at max level.` });
        return;
      }
      const cost = getUpgradeCost(parsed.stat, currentLevel);
      if (player.coins < cost) {
        res.status(400).json({ error: `Need ${cost} coins for ${spec.label} Level ${currentLevel + 1}.` });
        return;
      }
      const nextUpgrades = { ...player.upgrades, [parsed.stat]: currentLevel + 1 };
      const updated = await repo.applyUpgrade(player.id, nextUpgrades, player.coins - cost);
      res.json({ player: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upgrade failed' });
    }
  });

  router.patch('/profile/city', mutationLimiter, requirePlayer, async (req: AuthedRequest, res) => {
    try {
      const cityIds = CITIES.map((c) => c.id) as [CityId, ...CityId[]];
      const parsed = z.object({ cityId: z.enum(cityIds) }).parse(req.body);
      const player = req.player!;
      if (parsed.cityId !== 'miami' && !player.cityProgress[parsed.cityId]?.unlocked) {
        res.status(403).json({
          error: `${getCityById(parsed.cityId).name} is locked. Win 3 races in the previous city first.`
        });
        return;
      }
      const updated = await repo.updateCurrentCity(player.id, parsed.cityId);
      res.json({ player: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'City selection failed' });
    }
  });

  router.get('/leaderboard', readLimiter, async (_req, res) => {
    try {
      if (leaderboardCache && leaderboardCache.expiresAt > Date.now()) {
        res.json({ leaderboard: leaderboardCache.data });
        return;
      }
      const entries = await repo.getLeaderboard(50);
      leaderboardCache = { data: entries, expiresAt: Date.now() + 5000 };
      res.json({ leaderboard: entries });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch leaderboard' });
    }
  });

  router.get('/rooms', readLimiter, (_req, res) => {
    res.json({ rooms: roomManager.listPublicOpenRooms() });
  });

  return router;
}
