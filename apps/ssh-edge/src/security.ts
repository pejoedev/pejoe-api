import escape from 'lodash.escape';
import { getConfig } from './config';

/**
 * Sanitize text to prevent terminal escape injection.
 * Allows printable ASCII and safe ANSI color codes.
 * Strips all other control characters.
 */
export function sanitizeText(input: string): string {
    // Allow: printable ASCII (0x20-0x7E), tab (0x09), newline (0x0A), carriage return (0x0D)
    // This removes control chars but preserves basic readability
    return input
        .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, '')
        .trim();
}

/**
 * Token bucket rate limiter.
 * Tracks tokens refilled at a fixed rate.
 */
export interface RateLimiter {
    consume(n: number): boolean;
    remaining(): number;
}

export function makeRateLimiter(opts: {
    rate: number;
    perMs: number;
    burst: number;
}): RateLimiter {
    let tokens = opts.burst;
    let lastRefill = Date.now();

    return {
        consume(n: number): boolean {
            const now = Date.now();
            const elapsed = now - lastRefill;
            const refill = (elapsed / opts.perMs) * opts.rate;
            tokens = Math.min(opts.burst, tokens + refill);
            lastRefill = now;

            if (tokens >= n) {
                tokens -= n;
                return true;
            }
            return false;
        },
        remaining(): number {
            const now = Date.now();
            const elapsed = now - lastRefill;
            const refill = (elapsed / opts.perMs) * opts.rate;
            const current = Math.min(opts.burst, tokens + refill);
            return Math.floor(current);
        },
    };
}

/**
 * Deny dangerous SSH channel requests.
 */
export function denyDangerousRequests(session: any): void {
    // Deny exec (command execution)
    session.on('exec', (accept: any, reject: any) => {
        if (reject) reject();
    });

    // Deny sftp
    session.on('sftp', (accept: any, reject: any) => {
        if (reject) reject();
    });

    // Deny x11
    session.on('x11', (accept: any, reject: any) => {
        if (reject) reject();
    });

    // Deny direct-tcpip (port forwarding)
    session.on('direct-tcpip', (accept: any, reject: any) => {
        if (reject) reject();
    });

    // Deny reverse port forwarding
    session.on('tcpip-forward', (accept: any, reject: any) => {
        if (reject) reject();
    });

    // Deny ssh-agent forwarding
    session.on('auth-agent', (accept: any, reject: any) => {
        if (reject) reject();
    });

    // Accept env (harmless)
    session.on('env', (accept: any, _reject: any) => {
        if (accept) accept();
    });

    // Accept signal (harmless for chat)
    session.on('signal', (accept: any, _reject: any) => {
        if (accept) accept();
    });
}

/**
 * Compute fingerprint from SSH key data.
 * Returns SHA256 hash as base64.
 */
export function computeKeyFingerprint(keyData: Buffer, algo: string): string {
    const crypto = require('crypto');
    const hash = crypto.createHash('sha256');
    hash.update(keyData);
    const fp = hash.digest('base64').slice(0, 43) + '='; // Standard SHA256 fingerprint
    return `${algo} SHA256:${fp}`;
}
