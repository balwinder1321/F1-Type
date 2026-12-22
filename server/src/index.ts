import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, type WebSocket } from 'ws';
import { z } from 'zod';
import { CITIES, type CityId, type WsClientMessage } from '@formula-typing/shared';
import { createGuestIdentity, verifyGoogleOrFirebaseToken } from './auth/firebase.js';
import { getPlayerIdFromRequestCookies } from './auth/session.js';
import { config } from './config.js';
import { createRepository } from './db/repository.js';
import { RoomManager, type ClientSession } from './game/RoomManager.js';
import { createApiRouter } from './routes/api.js';
import { RedisCoordinator } from './scaling/redisCoordinator.js';

const cityIds = CITIES.map((c) => c.id) as [CityId, ...CityId[]];

const wsMessageSchema: z.ZodType<WsClientMessage> = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('auth'),
    token: z.string().optional(),
    guestName: z.string().max(24).optional(),
    reconnectToken: z.string().optional()
  }),
  z.object({ type: z.literal('matchmake'), cityId: z.enum(cityIds) }),
  z.object({
    type: z.literal('create_room'),
    cityId: z.enum(cityIds),
    isPrivate: z.boolean(),
    maxPlayers: z.number().int().min(2).max(6).optional()
  }),
  z.object({ type: z.literal('join_room'), roomCode: z.string().min(3).max(12) }),
  z.object({ type: z.literal('leave_room') }),
  z.object({ type: z.literal('set_ready'), ready: z.boolean() }),
  z.object({ type: z.literal('start_race') }),
  z.object({
    type: z.literal('type_char'),
    sentenceIndex: z.number().int().min(0),
    charIndex: z.number().int().min(0),
    char: z.string().max(8),
    clientTs: z.number()
  }),
  z.object({ type: z.literal('activate_boost'), clientTs: z.number() }),
  z.object({ type: z.literal('ping'), clientTs: z.number() })
]);

export async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: config.nodeEnv === 'production' ? undefined : false
    })
  );
  const allowedOrigins = config.corsOrigin
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const isAllowedOrigin = (origin: string | undefined): boolean => {
    if (!origin) return true;
    const clean = origin.replace(/\/+$/, '');
    if (allowedOrigins.includes(clean)) return true;
    if (config.allowVercelPreviews && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(clean)) {
      return true;
    }
    return false;
  };

  app.use(
    cors({
      origin: (origin, cb) => {
        if (isAllowedOrigin(origin)) cb(null, true);
        else cb(new Error('Origin not allowed by CORS'));
      },
      credentials: true
    })
  );
  app.use(express.json({ limit: '64kb' }));

  const repo = createRepository();
  const coordinator = new RedisCoordinator();
  await coordinator.init();

  const roomManager = new RoomManager(repo, coordinator);
  app.use('/api', createApiRouter(repo, roomManager, coordinator));

  // Serve built client static files in production if available, otherwise expose root health check
  const clientDist = path.resolve(process.cwd(), '../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({ service: 'formula-typing-server', status: 'ok', wsPath: '/ws' });
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

  const sessions = new Map<WebSocket, ClientSession>();

  wss.on('connection', async (ws, req) => {
    // Origin verification against Cross-Site WebSocket Hijacking (CSWSH)
    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(origin)) {
      ws.close(1008, 'Untrusted origin');
      return;
    }

    const session: ClientSession = {
      ws,
      player: null,
      roomId: null,
      reconnectToken: null,
      isAlive: true
    };
    sessions.set(ws, session);

    // Authenticate immediately from signed HttpOnly cookie if present
    const cookiePlayerId = getPlayerIdFromRequestCookies(req);
    if (cookiePlayerId) {
      const profile = await repo.getById(cookiePlayerId);
      if (profile) {
        session.player = profile;
        ws.send(
          JSON.stringify({
            type: 'authenticated',
            player: profile,
            reconnectToken: ''
          })
        );
      }
    }

    // Per-socket sliding-window rate limiter (blocks WS flood / spam bots)
    let msgWindowStart = Date.now();
    let msgCountInWindow = 0;

    ws.on('pong', () => {
      session.isAlive = true;
    });

    ws.on('message', async (raw) => {
      const now = Date.now();
      if (now - msgWindowStart > 1000) {
        msgWindowStart = now;
        msgCountInWindow = 0;
      }
      msgCountInWindow++;
      if (msgCountInWindow > 45) {
        ws.send(
          JSON.stringify({
            type: 'error',
            code: 'RATE_LIMITED',
            message: 'WebSocket message rate exceeded.'
          })
        );
        return;
      }

      try {
        const parsedJson = JSON.parse(raw.toString()) as unknown;
        const msg = wsMessageSchema.parse(parsedJson);

        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', clientTs: msg.clientTs, serverTs: Date.now() }));
          return;
        }

        if (msg.type === 'auth') {
          // Prefer existing HttpOnly cookie session
          if (session.player) {
            const reconnected = await roomManager.tryReconnect(
              session,
              session.player,
              msg.reconnectToken
            );
            ws.send(
              JSON.stringify({
                type: 'authenticated',
                player: session.player,
                reconnectToken: session.reconnectToken ?? ''
              })
            );
            if (reconnected) return;
            return;
          }

          // Fallback for token-based WS clients (e.g., load tests or Firebase token)
          if (msg.token && !msg.token.startsWith('guest_')) {
            const verified = await verifyGoogleOrFirebaseToken(msg.token);
            session.player = await repo.findOrCreateByFirebaseUid(
              verified.firebaseUid,
              verified.suggestedDisplayName,
              false
            );
          } else if (config.allowDevGuestAuth) {
            const guestSuffix = msg.token?.startsWith('guest_') ? msg.token.slice(6) : undefined;
            const identity = createGuestIdentity(msg.guestName, guestSuffix);
            session.player = await repo.findOrCreateByFirebaseUid(
              identity.firebaseUid,
              identity.suggestedDisplayName,
              true
            );
          } else {
            throw new Error('Authentication cookie required.');
          }

          await roomManager.tryReconnect(session, session.player, msg.reconnectToken);
          ws.send(
            JSON.stringify({
              type: 'authenticated',
              player: session.player,
              reconnectToken: session.reconnectToken ?? ''
            })
          );
          return;
        }

        if (!session.player) {
          ws.send(
            JSON.stringify({
              type: 'error',
              code: 'UNAUTHENTICATED',
              message: 'Please sign in before joining a race.'
            })
          );
          return;
        }

        // Refresh latest profile upgrades/car when entering a room
        if (msg.type === 'matchmake' || msg.type === 'create_room' || msg.type === 'join_room') {
          const fresh = await repo.getById(session.player.id);
          if (fresh) session.player = fresh;
        }

        switch (msg.type) {
          case 'matchmake':
            await roomManager.matchmake(session, msg.cityId);
            break;
          case 'create_room':
            await roomManager.createRoom(session, msg.cityId, msg.isPrivate, msg.maxPlayers);
            break;
          case 'join_room':
            await roomManager.joinRoomByCode(session, msg.roomCode);
            break;
          case 'leave_room':
            await roomManager.leaveRoom(session);
            break;
          case 'set_ready':
            await roomManager.setReady(session, msg.ready);
            break;
          case 'start_race':
            await roomManager.startRaceRequest(session);
            break;
          case 'type_char':
            await roomManager.handleTypeChar(session, msg);
            break;
          case 'activate_boost':
            roomManager.handleActivateBoost(session);
            break;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid request';
        if (ws.readyState === 1) {
          ws.send(JSON.stringify({ type: 'error', code: 'BAD_REQUEST', message }));
        }
      }
    });

    ws.on('close', () => {
      sessions.delete(ws);
      roomManager.handleDisconnect(session);
    });
  });

  // WebSocket heartbeat to clean up dead sockets
  const heartbeat = setInterval(() => {
    for (const [ws, session] of sessions.entries()) {
      if (!session.isAlive) {
        ws.terminate();
        sessions.delete(ws);
        roomManager.handleDisconnect(session);
        continue;
      }
      session.isAlive = false;
      ws.ping();
    }
  }, config.wsHeartbeatMs);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  await new Promise<void>((resolve) => {
    server.listen(config.port, () => {
      console.log(
        `[FORMULA TYPING] Server listening on http://localhost:${config.port} (WS: /ws, DB: ${repo.mode}, Scaling: ${coordinator.mode})`
      );
      resolve();
    });
  });

  return { server, wss, roomManager, coordinator };
}

if ((process.argv[1] && process.argv[1].endsWith('index.ts')) || process.argv[1]?.endsWith('index.js')) {
  void startServer();
}
