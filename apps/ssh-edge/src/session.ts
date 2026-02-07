import * as readline from 'readline';
import { v4 as uuid } from 'uuid';
import { chatCore } from './chatCore';
import { getBroadcaster } from './broadcaster';
import { sanitizeText, makeRateLimiter } from './security';
import { getConfig } from './config';
import { logger } from './logger';

interface AuthInfo {
    username: string;
    fingerprint: string;
}

/**
 * Format a timestamp for display
 */
function formatTime(ts: number): string {
    const date = new Date(ts);
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
}

/**
 * Format a chat message for display
 */
function formatMessage(ts: number, nick: string, text: string): string {
    return `[${formatTime(ts)}] ${nick}: ${text}`;
}

/**
 * Create and manage a single chat session
 */
export function createChatSession(
    stream: NodeJS.ReadWriteStream,
    auth: AuthInfo
): void {
    const sessionId = uuid();
    const cfg = getConfig();
    const broadcaster = getBroadcaster();

    // Create readline interface
    const rl = readline.createInterface({
        input: stream,
        output: stream,
        prompt: '> ',
    });

    // Get user nickname getter
    const getNick = chatCore.addUser(sessionId, auth);

    // Setup rate limiter
    const limiter = makeRateLimiter({
        rate: cfg.RATE_LIMIT_MSGS,
        perMs: cfg.RATE_LIMIT_WINDOW_MS,
        burst: cfg.RATE_LIMIT_BURST,
    });

    // Helper to write to stream with proper readline handling
    const say = (message: string): void => {
        // Clear current line and redraw
        readline.clearLine(stream, 0);
        readline.cursorTo(stream, 0);
        stream.write(message + '\n');
    };

    // Helper to write and redraw prompt
    const sayAndPrompt = (message: string): void => {
        say(message);
        rl.prompt();
    };

    // Display welcome banner
    say('');
    say('---=====[Pejoe.dev]=====---');
    say('Welcome to SSH Chat!');
    say('Type /help for available commands');
    say('---=====[Pejoe.dev]=====---');
    say('');

    // Display chat history
    const history = chatCore.getHistory();
    if (history.length > 0) {
        say('--- Chat History (last ' + Math.min(history.length, 50) + ' messages) ---');
        const recentHistory = history.slice(-50);
        for (const msg of recentHistory) {
            say(formatMessage(msg.ts, msg.nick, msg.text));
        }
        say('--- End of History ---');
        say('');
    } else {
        say('(no previous messages)');
        say('');
    }

    // Subscribe to events
    const unsubscribe = broadcaster.subscribe((event) => {
        switch (event.type) {
            case 'message':
                sayAndPrompt(formatMessage(event.ts, event.payload.nick, event.payload.text));
                break;
            case 'join':
                sayAndPrompt(`* ${event.payload.nick} joined`);
                break;
            case 'leave':
                sayAndPrompt(`* ${event.payload.nick} left`);
                break;
            case 'nick':
                sayAndPrompt(`* ${event.payload.old} is now ${event.payload.neu}`);
                break;
        }
    });

    // Announce join
    const currentNick = getNick();
    broadcaster.publish({
        type: 'join',
        ts: Date.now(),
        payload: { nick: currentNick },
    });

    say(`Your nickname is: ${currentNick}`);
    say('');

    // Handle input lines
    rl.on('line', (line) => {
        const raw = line.trim();
        if (!raw) {
            rl.prompt();
            return;
        }

        // Command handling
        if (raw.startsWith('/')) {
            const parts = raw.slice(1).split(/\s+/);
            const cmd = parts[0].toLowerCase();
            const args = parts.slice(1);

            switch (cmd) {
                case 'help':
                    say('Available commands:');
                    say('  /help           - Show this message');
                    say('  /nick <name>    - Change your nickname');
                    say('  /who            - List connected users');
                    say('  /quit           - Leave the chat');
                    break;

                case 'nick':
                    if (args.length === 0) {
                        say('Usage: /nick <newname>');
                    } else {
                        const desired = args.join(' ').slice(0, 32);
                        const res = chatCore.setNick(sessionId, desired);
                        if (res.ok && res.old && res.neu) {
                            broadcaster.publish({
                                type: 'nick',
                                ts: Date.now(),
                                payload: { old: res.old, neu: res.neu },
                            });
                            say(`* Your nick is now: ${res.neu}`);
                        } else {
                            say(`! ${res.error || 'Failed to change nick'}`);
                        }
                    }
                    break;

                case 'who':
                    const users = chatCore.listUsers();
                    if (users.length === 0) {
                        say('(no users online)');
                    } else {
                        say('Online users: ' + users.map((u) => u.nick).join(', '));
                    }
                    break;

                case 'quit':
                case 'exit':
                    rl.close();
                    return;

                default:
                    say(`! Unknown command: /${cmd}. Type /help for help.`);
            }

            rl.prompt();
            return;
        }

        // Regular message
        if (!limiter.consume(1)) {
            say('! Rate limited. Please wait before sending another message.');
            rl.prompt();
            return;
        }

        const sanitized = sanitizeText(raw).slice(0, cfg.MAX_MSG_LEN);
        if (!sanitized) {
            say('! Empty or invalid message.');
            rl.prompt();
            return;
        }

        const nick = getNick();
        const msg = chatCore.appendMessage(nick, sanitized);

        broadcaster.publish({
            type: 'message',
            ts: msg.ts,
            payload: { nick: msg.nick, text: msg.text },
        });

        rl.prompt();
    });

    // Handle disconnect
    rl.on('close', () => {
        unsubscribe();
        const leftNick = chatCore.removeUser(sessionId);
        if (leftNick) {
            broadcaster.publish({
                type: 'leave',
                ts: Date.now(),
                payload: { nick: leftNick },
            });
        }
        stream.end();
    });

    // Handle errors
    stream.on('error', (err) => {
        logger.error(
            {
                sessionId,
                error: String(err),
            },
            'stream error'
        );
        rl.close();
    });

    rl.prompt();
}
