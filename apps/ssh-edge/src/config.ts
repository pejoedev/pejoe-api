import path from 'path';

export interface Config {
    SSH_HOST: string;
    SSH_PORT: number;
    REDIS_URL: string | null;
    HISTORY_LIMIT: number;
    MAX_MSG_LEN: number;
    RATE_LIMIT_MSGS: number;
    RATE_LIMIT_WINDOW_MS: number;
    RATE_LIMIT_BURST: number;
    HOST_KEY_PATH: string;
    ALLOW_PASSWORD_DEV: boolean;
    LOG_LEVEL: string;
    NODE_ENV: string;
}

export function getConfig(): Config {
    const nodeEnv = process.env.NODE_ENV || 'development';
    const isProduction = nodeEnv === 'production';

    const hostKeyPath =
        process.env.HOST_KEY_PATH || path.join(process.cwd(), 'secrets', 'ssh_host_ed25519_key');

    if (isProduction && !process.env.HOST_KEY_PATH) {
        throw new Error('HOST_KEY_PATH must be set in production');
    }

    return {
        SSH_HOST: process.env.SSH_HOST || '0.0.0.0',
        SSH_PORT: parseInt(process.env.SSH_PORT || '22223', 10),
        REDIS_URL: process.env.REDIS_URL || null,
        HISTORY_LIMIT: parseInt(process.env.HISTORY_LIMIT || '5000', 10),
        MAX_MSG_LEN: parseInt(process.env.MAX_MSG_LEN || '2000', 10),
        RATE_LIMIT_MSGS: parseInt(process.env.RATE_LIMIT_MSGS || '5', 10),
        RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '3000', 10),
        RATE_LIMIT_BURST: parseInt(process.env.RATE_LIMIT_BURST || '10', 10),
        HOST_KEY_PATH: hostKeyPath,
        ALLOW_PASSWORD_DEV: !isProduction && (process.env.ALLOW_PASSWORD_DEV !== 'false'),
        LOG_LEVEL: process.env.LOG_LEVEL || 'info',
        NODE_ENV: nodeEnv,
    };
}
