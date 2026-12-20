/**
 * FORMULA TYPING - WebSocket Concurrency & Throughput Load Test
 * Usage:
 *   npm run loadtest
 *   WS_URL=ws://localhost:3001/ws CONCURRENT_ROOMS=25 PLAYERS_PER_ROOM=4 npm run loadtest
 */
import { WebSocket } from 'ws';
import type { WsServerMessage } from '@formula-typing/shared';

const WS_URL = process.env.WS_URL || 'ws://localhost:3001/ws';
const CONCURRENT_ROOMS = Number(process.env.CONCURRENT_ROOMS || 10);
const PLAYERS_PER_ROOM = Number(process.env.PLAYERS_PER_ROOM || 2);

function connectClient(id: number): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    ws.once('open', () => resolve(ws));
    ws.once('error', (err) => reject(new Error(`Client ${id} failed: ${err.message}`)));
  });
}

async function runLoadTest() {
  const totalClients = CONCURRENT_ROOMS * PLAYERS_PER_ROOM;
  console.log(
    `Starting load test: ${CONCURRENT_ROOMS} rooms x ${PLAYERS_PER_ROOM} racers = ${totalClients} WebSocket clients -> ${WS_URL}`
  );

  const startedAt = Date.now();
  let connected = 0;
  let errors = 0;
  const sockets: WebSocket[] = [];

  for (let r = 0; r < CONCURRENT_ROOMS; r++) {
    let roomCode: string | null = null;
    for (let p = 0; p < PLAYERS_PER_ROOM; p++) {
      const idx = r * PLAYERS_PER_ROOM + p;
      try {
        const ws = await connectClient(idx);
        sockets.push(ws);
        connected++;

        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString()) as WsServerMessage;
          if (msg.type === 'room_joined' && p === 0 && msg.room.roomCode) {
            roomCode = msg.room.roomCode;
          }
          if (msg.type === 'error') {
            errors++;
          }
        });

        ws.send(
          JSON.stringify({
            type: 'auth',
            token: `guest:loadtest_${idx}_${Date.now()}`,
            guestName: `LoadBot${idx}`
          })
        );

        await new Promise((res) => setTimeout(res, 25));

        if (p === 0) {
          ws.send(JSON.stringify({ type: 'create_room', cityId: 'miami', isPrivate: true }));
          await new Promise((res) => setTimeout(res, 60));
        } else if (roomCode) {
          ws.send(JSON.stringify({ type: 'join_room', roomCode }));
        }
      } catch (err) {
        errors++;
        console.error(err);
      }
    }
  }

  const elapsedMs = Date.now() - startedAt;
  console.log(
    `Connected ${connected}/${totalClients} clients across ${CONCURRENT_ROOMS} rooms in ${elapsedMs}ms (errors=${errors}).`
  );

  await new Promise((res) => setTimeout(res, 1500));
  for (const ws of sockets) ws.close();
  process.exit(errors > 0 ? 1 : 0);
}

void runLoadTest();
