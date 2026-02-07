import { v4 as uuid } from 'uuid';
import { getConfig } from './config';
import { logger } from './logger';

export interface User {
    username: string;
    fingerprint: string;
}

export interface Message {
    id: string;
    ts: number;
    nick: string;
    text: string;
}

interface UserRecord {
    user: User;
    nick: string;
    connectedAt: number;
}

const users = new Map<string, UserRecord>();
const nicks = new Map<string, string>(); // nick -> sessionId
const history: Message[] = [];

const cfg = getConfig();

function uniqueNick(base: string): string {
    let candidate = base.replace(/[^a-zA-Z0-9_\-\.]/g, '').slice(0, 16) || 'user';
    if (!nicks.has(candidate)) return candidate;

    for (let i = 1; i < 10000; i++) {
        const c = `${candidate}${i}`;
        if (!nicks.has(c)) return c;
    }

    return `${candidate}-${Math.floor(Math.random() * 1e6)}`;
}

export const chatCore = {
    addUser(sessionId: string, user: User): () => string {
        const nick = uniqueNick(user.username);
        users.set(sessionId, { user, nick, connectedAt: Date.now() });
        nicks.set(nick, sessionId);

        logger.info(
            {
                sessionId,
                username: user.username,
                nick,
                fingerprint: user.fingerprint.slice(0, 16),
            },
            'user joined'
        );

        return () => {
            const record = users.get(sessionId);
            return record?.nick || 'unknown';
        };
    },

    removeUser(sessionId: string): string | null {
        const info = users.get(sessionId);
        if (!info) return null;

        users.delete(sessionId);
        nicks.delete(info.nick);

        logger.info(
            {
                sessionId,
                nick: info.nick,
            },
            'user left'
        );

        return info.nick;
    },

    listUsers(): Array<{ nick: string }> {
        return Array.from(users.values()).map((v) => ({ nick: v.nick }));
    },

    setNick(sessionId: string, desired: string): { ok: boolean; old?: string; neu?: string; error?: string } {
        const info = users.get(sessionId);
        if (!info) return { ok: false, error: 'not found' };

        const clean = desired.replace(/[^a-zA-Z0-9_\-\.]/g, '').trim();
        if (!clean) return { ok: false, error: 'invalid nick' };
        if (clean.length > 32) return { ok: false, error: 'too long' };
        if (nicks.has(clean)) return { ok: false, error: 'nick taken' };

        const old = info.nick;
        nicks.delete(old);
        info.nick = clean;
        nicks.set(clean, sessionId);

        logger.info(
            {
                sessionId,
                oldNick: old,
                newNick: clean,
            },
            'nick changed'
        );

        return { ok: true, old, neu: clean };
    },

    appendMessage(nick: string, text: string): Message {
        const msg: Message = {
            id: uuid(),
            ts: Date.now(),
            nick,
            text,
        };
        history.push(msg);

        if (history.length > cfg.HISTORY_LIMIT) {
            const removed = history.length - cfg.HISTORY_LIMIT;
            history.splice(0, removed);
        }

        return msg;
    },

    getHistory(): Message[] {
        return history.slice();
    },

    // For testing
    clearHistory(): void {
        history.length = 0;
    },
};
