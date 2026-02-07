import * as fs from 'fs';
import { Server, ServerOptions, Connection } from 'ssh2';
import { createChatSession } from './session';
import { denyDangerousRequests, computeKeyFingerprint } from './security';
import { getConfig } from './config';
import { logger } from './logger';
import { initBroadcaster } from './broadcaster';

interface AuthContext {
    username: string;
    fingerprint: string;
}

function createSshServer(): Server {
    const cfg = getConfig();

    // Read host key
    let hostKeyData: Buffer;
    try {
        hostKeyData = fs.readFileSync(cfg.HOST_KEY_PATH);
    } catch (err) {
        logger.error(
            {
                hostKeyPath: cfg.HOST_KEY_PATH,
                error: String(err),
            },
            'Failed to read host key'
        );
        throw new Error(`Cannot read host key from ${cfg.HOST_KEY_PATH}`);
    }

    const serverOptions: ServerOptions = {
        hostKeys: [hostKeyData],
    };

    const server = new Server(serverOptions, (client: Connection) => {
        let authenticated = false;
        let authContext: AuthContext | null = null;

        logger.info({}, 'new client connection');

        // Handle authentication
        client.on('authentication', (ctx: any) => {
            if (ctx.method === 'publickey') {
                try {
                    const fingerprint = computeKeyFingerprint(ctx.key.data, ctx.key.algo);
                    authContext = {
                        username: ctx.username,
                        fingerprint,
                    };

                    logger.info(
                        {
                            username: ctx.username,
                            fingerprint,
                            keyType: ctx.key.algo,
                        },
                        'public key authentication'
                    );

                    authenticated = true;
                    ctx.accept();
                } catch (err) {
                    logger.warn(
                        {
                            error: String(err),
                        },
                        'public key auth failed'
                    );
                    ctx.reject();
                }
            } else if (ctx.method === 'password' && cfg.ALLOW_PASSWORD_DEV) {
                authContext = {
                    username: ctx.username,
                    fingerprint: 'password-dev',
                };

                logger.info(
                    {
                        username: ctx.username,
                        method: 'password (dev mode)',
                    },
                    'password authentication'
                );

                authenticated = true;
                ctx.accept();
            } else {
                logger.warn(
                    {
                        method: ctx.method,
                        username: ctx.username,
                    },
                    'authentication rejected'
                );
                ctx.reject();
            }
        });

        // Handle ready state
        client.on('ready', () => {
            if (!authenticated || !authContext) {
                logger.warn({}, 'client ready but not authenticated');
                client.end();
                return;
            }

            // Handle session requests
            client.on('session', (accept: any, reject: any) => {
                const session = accept();

                // Accept PTY
                session.on('pty', (accept: any, reject: any, info: any) => {
                    logger.debug(
                        {
                            cols: info.cols,
                            rows: info.rows,
                        },
                        'pty requested'
                    );
                    if (accept) {
                        accept();
                    }
                });

                // Handle window changes
                session.on('window-change', (accept: any, reject: any, info: any) => {
                    logger.debug(
                        {
                            cols: info.cols,
                            rows: info.rows,
                        },
                        'window change'
                    );
                    if (accept) {
                        accept();
                    }
                });

                // Accept shell
                session.on('shell', (accept: any, reject: any) => {
                    logger.debug({}, 'shell requested');
                    const stream = accept();
                    createChatSession(stream, authContext!);
                });

                // Deny dangerous operations
                denyDangerousRequests(session);
            });
        });

        client.on('error', (err: Error) => {
            logger.error(
                {
                    error: String(err),
                },
                'client error'
            );
        });

        client.on('close', () => {
            logger.info({}, 'client disconnected');
        });

        client.on('end', () => {
            logger.debug({}, 'client ended');
        });
    });

    return server;
}

async function main(): Promise<void> {
    try {
        const cfg = getConfig();

        logger.info(
            {
                nodeEnv: cfg.NODE_ENV,
                logLevel: cfg.LOG_LEVEL,
                redisUrl: cfg.REDIS_URL ? '***' : 'none (local)',
            },
            'Starting SSH chat server'
        );

        // Initialize broadcaster
        initBroadcaster();

        // Create and start server
        const server = createSshServer();
        const cfg2 = getConfig();

        server.listen(cfg2.SSH_PORT, cfg2.SSH_HOST, () => {
            logger.info(
                {
                    host: cfg2.SSH_HOST,
                    port: cfg2.SSH_PORT,
                },
                'SSH chat server listening'
            );

            console.log('');
            console.log('SSH Chat Server running!');
            console.log(`Connect with: ssh <username>@${cfg2.SSH_HOST} -p ${cfg2.SSH_PORT}`);
            console.log('');
        });

        // Graceful shutdown
        process.on('SIGTERM', () => {
            logger.info({}, 'SIGTERM received, shutting down');
            server.close(() => {
                process.exit(0);
            });
        });

        process.on('SIGINT', () => {
            logger.info({}, 'SIGINT received, shutting down');
            server.close(() => {
                process.exit(0);
            });
        });
    } catch (err) {
        logger.error(
            {
                error: String(err),
            },
            'Fatal error'
        );
        process.exit(1);
    }
}

main();
