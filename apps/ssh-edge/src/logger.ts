import { getConfig } from './config';

type LogLevel = 'error' | 'warn' | 'info' | 'debug';

interface LogContext {
    [key: string]: unknown;
}

class Logger {
    private logLevel: number;
    private levelMap = { error: 0, warn: 1, info: 2, debug: 3 };

    constructor() {
        const cfg = getConfig();
        this.logLevel = this.levelMap[cfg.LOG_LEVEL as LogLevel] ?? 2;
    }

    private shouldLog(level: LogLevel): boolean {
        return this.levelMap[level] <= this.logLevel;
    }

    private format(level: LogLevel, ctx: LogContext, message: string): string {
        const timestamp = new Date().toISOString();
        const contextStr = Object.keys(ctx).length > 0 ? ' ' + JSON.stringify(ctx) : '';
        return `[${timestamp}] ${level.toUpperCase()} ${message}${contextStr}`;
    }

    error(ctx: LogContext, message: string): void {
        if (this.shouldLog('error')) {
            console.error(this.format('error', ctx, message));
        }
    }

    warn(ctx: LogContext, message: string): void {
        if (this.shouldLog('warn')) {
            console.warn(this.format('warn', ctx, message));
        }
    }

    info(ctx: LogContext, message: string): void {
        if (this.shouldLog('info')) {
            console.log(this.format('info', ctx, message));
        }
    }

    debug(ctx: LogContext, message: string): void {
        if (this.shouldLog('debug')) {
            console.log(this.format('debug', ctx, message));
        }
    }
}

export const logger = new Logger();
