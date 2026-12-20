import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { WsServerMessage } from '@formula-typing/shared';
import { RoomManager, type ClientSession } from '../src/game/RoomManager.ts';
import { RedisCoordinator } from '../src/scaling/redisCoordinator.ts';
import { createRepository } from '../src/db/repository.ts';

function connectWs(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function waitForMessage<T extends WsServerMessage['type']>(
  ws: WebSocket,
  type: T,
  timeoutMs = 6000
): Promise<Extract<WsServerMessage, { type: T }>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', handler);
      reject(new Error(`Timed out waiting for ${type}`));
    }, timeoutMs);

    const handler = (raw: Buffer) => {
      const msg = JSON.parse(raw.toString()) as WsServerMessage;
      if (msg.type === type) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(msg as Extract<WsServerMessage, { type: T }>);
      }
    };
    ws.on('message', handler);
  });
}

test('Authoritative multiplayer room: 2 real racers join, start, type, and reject paste', async (t) => {
  const repo = createRepository();
  const coordinator = new RedisCoordinator();
  const manager = new RoomManager(repo, coordinator);

  const server = http.createServer();
  const wss = new WebSocketServer({ server, path: '/ws' });
  const sessions = new Map<WebSocket, ClientSession>();

  t.after(async () => {
    for (const ws of sessions.keys()) ws.terminate();
    await new Promise<void>((resolve) => wss.close(() => server.close(() => resolve())));
  });

  wss.on('connection', (ws) => {
    const session: ClientSession = {
      ws,
      player: null,
      roomId: null,
      reconnectToken: null,
      isAlive: true
    };
    sessions.set(ws, session);
    ws.on('message', async (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'auth') {
        const p = await repo.findOrCreateByFirebaseUid(msg.token, msg.guestName, true);
        session.player = p;
        ws.send(JSON.stringify({ type: 'authenticated', player: p, reconnectToken: '' }));
      } else if (msg.type === 'create_room') {
        await manager.createRoom(session, msg.cityId, msg.isPrivate);
      } else if (msg.type === 'join_room') {
        await manager.joinRoomByCode(session, msg.roomCode);
      } else if (msg.type === 'set_ready') {
        await manager.setReady(session, msg.ready);
      } else if (msg.type === 'type_char') {
        await manager.handleTypeChar(session, msg);
      }
    });
    ws.on('close', () => manager.handleDisconnect(session));
  });

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const url = `ws://127.0.0.1:${addr.port}/ws`;

  const ws1 = await connectWs(url);
  const ws2 = await connectWs(url);

  const auth1 = waitForMessage(ws1, 'authenticated');
  ws1.send(JSON.stringify({ type: 'auth', token: 'guest_test_p1', guestName: 'DriverOne' }));
  await auth1;

  const auth2 = waitForMessage(ws2, 'authenticated');
  ws2.send(JSON.stringify({ type: 'auth', token: 'guest_test_p2', guestName: 'DriverTwo' }));
  await auth2;

  const joined1 = waitForMessage(ws1, 'room_joined');
  ws1.send(JSON.stringify({ type: 'create_room', cityId: 'miami', isPrivate: true }));
  const room1 = await joined1;
  const code = room1.room.roomCode!;
  assert.ok(code);

  const batch1Promise = waitForMessage(ws1, 'sentence_batch');
  const batch2Promise = waitForMessage(ws2, 'sentence_batch');

  const joined2 = waitForMessage(ws2, 'room_joined');
  ws2.send(JSON.stringify({ type: 'join_room', roomCode: code }));
  await joined2;

  ws2.send(JSON.stringify({ type: 'set_ready', ready: true }));

  const [batch1, batch2] = await Promise.all([batch1Promise, batch2Promise]);
  assert.ok(batch1.sentences.length > 0);
  assert.ok(batch2.sentences.length > 0);

  // Wait for countdown (3.5s) to transition to 'racing'
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Race did not transition to racing')), 5500);
    const onMsg = (raw: Buffer) => {
      const m = JSON.parse(raw.toString()) as WsServerMessage;
      if (m.type === 'room_state' && m.room.status === 'racing') {
        clearTimeout(timer);
        ws1.off('message', onMsg);
        resolve();
      }
    };
    ws1.on('message', onMsg);
  });

  // Verify anti-cheat blocks paste (multi-char string)
  const rejectPromise = waitForMessage(ws1, 'type_ack');
  ws1.send(
    JSON.stringify({
      type: 'type_char',
      sentenceIndex: 0,
      charIndex: 0,
      char: 'PASTED_TEXT',
      clientTs: Date.now()
    })
  );
  const rejectAck = await rejectPromise;
  assert.equal(rejectAck.correct, false);
  assert.ok(rejectAck.rejectedReason?.includes('Paste'));

  // Verify valid character accelerates car
  const validPromise = waitForMessage(ws1, 'type_ack');
  ws1.send(
    JSON.stringify({
      type: 'type_char',
      sentenceIndex: 0,
      charIndex: 0,
      char: batch1.sentences[0][0],
      clientTs: Date.now()
    })
  );
  const validAck = await validPromise;
  assert.equal(validAck.correct, true);
  assert.ok(validAck.speed > 0);

  ws1.close();
  ws2.close();
  await new Promise<void>((resolve) => wss.close(() => server.close(() => resolve())));
});
