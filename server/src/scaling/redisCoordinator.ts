import { Redis } from 'ioredis';
import type { CityId } from '@formula-typing/shared';
import { config } from '../config.js';

export interface DistributedRoomInfo {
  roomId: string;
  roomCode: string | null;
  cityId: CityId;
  nodeId: string;
  playerCount: number;
  maxPlayers: number;
  status: string;
}

/**
 * Coordinates room discovery and cross-node pub/sub via Redis when REDIS_URL is provided.
 * Gracefully runs in single-node in-memory mode when REDIS_URL is omitted.
 */
export class RedisCoordinator {
  private pub: Redis | null = null;
  private sub: Redis | null = null;
  private localRoomDirectory = new Map<string, DistributedRoomInfo>();
  private connected = false;

  async init(): Promise<void> {
    if (!config.redisUrl) {
      console.log('[Scaling] REDIS_URL not set; running single-node memory coordinator');
      return;
    }

    try {
      this.pub = new Redis(config.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
      this.sub = new Redis(config.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });

      await Promise.all([this.pub.connect(), this.sub.connect()]);
      await this.sub.subscribe('ft:cluster:events');
      this.connected = true;
      console.log(`[Scaling] Redis connected on node ${config.nodeId}`);
    } catch (err) {
      console.warn('[Scaling] Redis connection failed, falling back to memory mode:', err);
      this.pub?.disconnect();
      this.sub?.disconnect();
      this.pub = null;
      this.sub = null;
      this.connected = false;
    }
  }

  get mode(): 'redis' | 'memory' {
    return this.connected ? 'redis' : 'memory';
  }

  async registerRoom(info: DistributedRoomInfo): Promise<void> {
    this.localRoomDirectory.set(info.roomId, info);
    if (!this.pub || !this.connected) return;

    const pipeline = this.pub.pipeline();
    pipeline.hset('ft:rooms', info.roomId, JSON.stringify(info));
    if (info.roomCode) {
      pipeline.set(`ft:code:${info.roomCode}`, info.roomId, 'EX', 3600);
    }
    await pipeline.exec();
  }

  async unregisterRoom(roomId: string, roomCode: string | null): Promise<void> {
    this.localRoomDirectory.delete(roomId);
    if (!this.pub || !this.connected) return;

    const pipeline = this.pub.pipeline();
    pipeline.hdel('ft:rooms', roomId);
    if (roomCode) {
      pipeline.del(`ft:code:${roomCode}`);
    }
    await pipeline.exec();
  }

  async publishClusterEvent(event: string, payload: unknown): Promise<void> {
    if (!this.pub || !this.connected) return;
    await this.pub.publish('ft:cluster:events', JSON.stringify({ nodeId: config.nodeId, event, payload }));
  }

  async close(): Promise<void> {
    await Promise.all([this.pub?.quit(), this.sub?.quit()]);
  }
}
