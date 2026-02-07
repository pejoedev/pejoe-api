import { EventEmitter } from 'events';
import Redis from 'ioredis';
import { getConfig } from './config';
import { logger } from './logger';

export type ChatEvent =
    | { type: 'join'; ts: number; payload: { nick: string } }
    | { type: 'leave'; ts: number; payload: { nick: string } }
    | { type: 'message'; ts: number; payload: { nick: string; text: string } }
    | { type: 'nick'; ts: number; payload: { old: string; neu: string } };

type EventHandler = (ev: ChatEvent) => void;

class LocalBroadcaster {
    private bus: EventEmitter;

    constructor() {
        this.bus = new EventEmitter();
    }

    publish(ev: ChatEvent): void {
        this.bus.emit('event', ev);
    }

    subscribe(handler: EventHandler): () => void {
        this.bus.on('event', handler);
        return () => {
            this.bus.off('event', handler);
        };
    }
}

class RedisBroadcaster {
    private pubClient: Redis;
    private subClient: Redis;
    private handlers: Set<EventHandler> = new Set();
    private channel = 'ssh-chat:events';

    constructor(redisUrl: string) {
        this.pubClient = new Redis(redisUrl);
        this.subClient = new Redis(redisUrl);

        this.subClient.on('message', (channel, message) => {
            if (channel === this.channel) {
                try {
                    const ev = JSON.parse(message) as ChatEvent;
                    this.handlers.forEach((h) => h(ev));
                } catch (e) {
                    logger.error({ error: String(e) }, 'failed to parse redis message');
                }
            }
        });

        this.subClient.subscribe(this.channel, (err) => {
            if (err) {
                logger.error({ error: String(err) }, 'failed to subscribe to redis channel');
            } else {
                logger.info({}, 'subscribed to redis channel');
            }
        });
    }

    publish(ev: ChatEvent): void {
        try {
            this.pubClient.publish(this.channel, JSON.stringify(ev));
        } catch (e) {
            logger.error({ error: String(e) }, 'failed to publish to redis');
        }
    }

    subscribe(handler: EventHandler): () => void {
        this.handlers.add(handler);
        return () => {
            this.handlers.delete(handler);
        };
    }

    async close(): Promise<void> {
        await this.pubClient.quit();
        await this.subClient.quit();
    }
}

export interface Broadcaster {
    publish(ev: ChatEvent): void;
    subscribe(handler: EventHandler): () => void;
}

let instance: Broadcaster | null = null;

export function initBroadcaster(): Broadcaster {
    const cfg = getConfig();

    if (cfg.REDIS_URL) {
        logger.info({ redisUrl: cfg.REDIS_URL }, 'initializing redis broadcaster');
        instance = new RedisBroadcaster(cfg.REDIS_URL);
    } else {
        logger.info({}, 'initializing local broadcaster');
        instance = new LocalBroadcaster();
    }

    return instance;
}

export function getBroadcaster(): Broadcaster {
    if (!instance) {
        throw new Error('Broadcaster not initialized. Call initBroadcaster() first.');
    }
    return instance;
}
