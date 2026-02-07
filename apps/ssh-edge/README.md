# SSH Chat Edge - SSH-based Multi-User Chat Server

A lightweight, real-time SSH-based chat server built with Node.js. Supports multiple concurrent connections, in-memory chat history, and Redis pub/sub for distributed scaling.

## Features

- **SSH Access**: Connect via standard OpenSSH client
- **Public Key Authentication**: SSH key-based auth (recommended)
- **Password Auth**: Fallback password authentication (development mode only)
- **Real-time Messaging**: Instant message delivery across all connected users
- **Presence**: Join/leave notifications
- **Rate Limiting**: Token bucket rate limiter to prevent spam
- **Security**: No SFTP, exec, or port forwarding allowed
- **In-Memory History**: Configurable message history (default: 5000 messages)
- **Distributed**: Optional Redis pub/sub for multi-instance deployments
- **Structured Logging**: JSON-compatible logs for monitoring

## Quick Start

### Prerequisites

- Node.js 18+
- npm or yarn
- SSH key pair (for key-based auth) - optional, can use password auth for dev

### Installation

1. Generate SSH host key:
```bash
mkdir -p secrets
ssh-keygen -t ed25519 -N "" -f ./secrets/ssh_host_ed25519_key
chmod 600 ./secrets/ssh_host_ed25519_key
```

2. Install dependencies from root:
```bash
npm install
cd apps/ssh-edge
npm install
cd ../..
```

3. Start the SSH edge server:
```bash
npm run dev:ssh-edge
```

By default, it listens on `127.0.0.1:2222`.

### Connecting as a Client

**Using password (development mode, no key required):**
```bash
ssh test@127.0.0.1 -p 2222
# When prompted for password, enter anything
```

**Using SSH key (recommended for production):**
```bash
ssh -i ~/.ssh/id_ed25519 test@127.0.0.1 -p 2222
```

Or simply if your SSH agent has the key:
```bash
ssh test@127.0.0.1 -p 2222
```

## Chat Commands

Once connected, you can use the following commands:

- `/help` - Show available commands
- `/nick <new_name>` - Change your nickname
- `/who` - List all connected users
- `/quit` - Disconnect and leave chat
- Regular text - Send a message to the lobby

## Configuration

Configure via environment variables:

```bash
# SSH Server
SSH_HOST=0.0.0.0              # Bind address (default: 0.0.0.0)
SSH_PORT=2222                 # Port (default: 2222)
HOST_KEY_PATH=./secrets/ssh_host_ed25519_key  # Path to host key

# Chat Settings
HISTORY_LIMIT=5000            # Max messages to keep in memory
MAX_MSG_LEN=2000              # Max message length
RATE_LIMIT_MSGS=5             # Tokens per window
RATE_LIMIT_WINDOW_MS=3000     # Token refill window (ms)
RATE_LIMIT_BURST=10           # Max burst tokens

# Redis (optional, for distributed deployments)
REDIS_URL=redis://localhost:6379  # Leave unset for single-instance (local events)

# Logging
LOG_LEVEL=info                # error, warn, info, debug

# Auth (Development)
ALLOW_PASSWORD_DEV=true       # Allow password auth in non-production
NODE_ENV=development          # Set to 'production' to disable password auth
```

### Example .env file:
```
SSH_HOST=0.0.0.0
SSH_PORT=2222
LOG_LEVEL=info
ALLOW_PASSWORD_DEV=true
NODE_ENV=development
```

## Architecture

### Modules

- **server.ts**: SSH server entry point, authentication handler, session manager
- **session.ts**: Individual chat session manager, readline interface, command parsing
- **chatCore.ts**: In-memory data structures for users, nicknames, and message history
- **broadcaster.ts**: Event publishing (local EventEmitter or Redis pub/sub)
- **security.ts**: Input sanitization, rate limiting, dangerous request denials
- **logger.ts**: Structured logging
- **config.ts**: Configuration management

### Data Flow

```
SSH Client
    |
    v
SSH Server (server.ts)
    |
    +---> Authentication (public key or password)
    |
    v
Session Handler (session.ts)
    |
    +---> Readline input
    |
    +---> chatCore (validate, store)
    |
    +---> Broadcaster (publish event)
    |        |
    |        +---> Local EventEmitter (single-instance)
    |        +---> Redis pub/sub (multi-instance)
    |
    v
All Connected Sessions
    |
    +---> Display message/notification
```

### Single-Instance vs Distributed

**Single-Instance (Default):**
- Uses local EventEmitter for broadcasting
- Chat history in Node process memory
- Clears on restart
- No Redis dependency

**Distributed (with Redis):**
- Set `REDIS_URL` environment variable
- Uses Redis pub/sub for broadcasting
- Still keeps history in-memory per instance (not persisted)
- Instances see real-time messages but don't share history
- Scale horizontally by spinning up more ssh-edge instances

## Security Notes

### Authentication

- **Public Key (Recommended)**: SSH public key authentication validates key fingerprint
- **Password (Development Only)**: Enabled only when `NODE_ENV !== 'production'` and `ALLOW_PASSWORD_DEV !== 'false'`
  - In production: Must set `NODE_ENV=production` to disable password auth

### Denied Operations

The following SSH channel operations are explicitly rejected:

- `exec` - Command execution (no arbitrary shells)
- `sftp` - File transfer
- `x11` - X11 forwarding
- `direct-tcpip` - Port forwarding
- `tcpip-forward` - Reverse port forwarding
- `auth-agent` - SSH agent forwarding

### Input Sanitization

- Chat messages are sanitized to remove control characters
- Max message length enforced (default: 2000 bytes)
- Terminal escape sequences filtered to prevent injection

### Rate Limiting

- Token bucket rate limiter per session
- Default: 5 messages per 3 seconds, burst up to 10
- Users see "Rate limited" message if they exceed limits

## Scripts

```bash
# Development
npm run dev:ssh-edge          # Start with nodemon (auto-reload)

# Production
npm run build:ssh-edge        # Build TypeScript
npm run start:ssh-edge        # Run compiled version

# Linting & Type Checking
npm run lint                  # Lint all source
npm run format                # Format code (prettier)
```

## Systemd Service (Optional)

Create `/etc/systemd/system/ssh-chat.service`:

```ini
[Unit]
Description=SSH Chat Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/home/user/pejoe-api
ExecStart=/usr/bin/npm run start:ssh-edge
Restart=on-failure
RestartSec=5s
User=www-data
Environment="NODE_ENV=production"
Environment="SSH_HOST=0.0.0.0"
Environment="SSH_PORT=2222"
Environment="HOST_KEY_PATH=/etc/ssh-chat/ssh_host_ed25519_key"

[Install]
WantedBy=multi-user.target
```

Then:
```bash
sudo systemctl enable ssh-chat
sudo systemctl start ssh-chat
```

## Docker (Optional)

Example Dockerfile:

```dockerfile
FROM node:20-alpine

WORKDIR /app

# Copy root package.json and install
COPY package*.json ./
RUN npm ci

# Copy ssh-edge and install
COPY apps/ssh-edge apps/ssh-edge/
WORKDIR /app/apps/ssh-edge
RUN npm ci

# Build TypeScript
WORKDIR /app
RUN npm run build:ssh-edge

# Generate host key
RUN mkdir -p /app/secrets && \
    ssh-keygen -t ed25519 -N "" -f /app/secrets/ssh_host_ed25519_key

EXPOSE 2222

CMD ["npm", "run", "start:ssh-edge"]
```

Build and run:
```bash
docker build -t ssh-chat .
docker run -p 2222:2222 -e NODE_ENV=production ssh-chat
```

## Testing

### Manual Testing

1. Open two terminals

2. Terminal 1 - Start server:
```bash
npm run dev:ssh-edge
```

3. Terminal 2 - Connect as first user:
```bash
ssh user1@127.0.0.1 -p 2222
# Type: hello from user1
# Type: /who
```

4. Terminal 3 - Connect as second user:
```bash
ssh user2@127.0.0.1 -p 2222
# Type: hello from user2
```

5. Verify:
   - Both users see each other's messages
   - `/who` shows both users
   - Join/leave notifications appear
   - Restart server and verify history is empty

### Load Testing

For basic rate limiting testing:

```bash
ssh user@127.0.0.1 -p 2222
# Type rapidly: hello, world, test, foo, bar, baz, qux, and observe rate limit message
```

## Troubleshooting

### Connection Refused
- Check SSH server is running: `npm run dev:ssh-edge`
- Verify port 2222 is not in use: `lsof -i :2222`
- Check firewall rules if connecting remotely

### Authentication Failed
- Verify host key exists: `ls -la ./secrets/ssh_host_ed25519_key`
- For key-based auth: ensure your public key is available to SSH agent or passed via `-i`
- For password auth: ensure `NODE_ENV !== production` and `ALLOW_PASSWORD_DEV !== false`

### Missing Messages
- Messages are in-memory; restarting server clears history
- If using Redis, ensure Redis is running and `REDIS_URL` is correct

### Rate Limit Too Strict/Lenient
- Adjust `RATE_LIMIT_MSGS`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_BURST` env vars
- Example: 10 msgs per 5 seconds: `RATE_LIMIT_MSGS=10 RATE_LIMIT_WINDOW_MS=5000 RATE_LIMIT_BURST=20`

## Monitoring & Logs

Logs are printed to stdout in JSON-friendly format:

```
[2024-02-07T10:30:45.123Z] INFO SSH chat server listening {"host":"0.0.0.0","port":2222}
[2024-02-07T10:30:50.456Z] INFO user joined {"sessionId":"abc123","username":"alice","nick":"alice","fingerprint":"SHA256:..."}
```

For production, pipe logs to a monitoring service or file:

```bash
npm run start:ssh-edge >> /var/log/ssh-chat.log 2>&1 &
```

## Performance Tuning

- **Message History**: Reduce `HISTORY_LIMIT` if memory is constrained
- **Rate Limiting**: Increase `RATE_LIMIT_WINDOW_MS` or `RATE_LIMIT_MSGS` for higher throughput
- **Redis**: Enable Redis pub/sub (`REDIS_URL`) for multi-instance deployments

## Future Enhancements

- [ ] Persistent history (database backend)
- [ ] Multiple rooms/channels
- [ ] Direct messaging (@mention)
- [ ] User profiles and avatars
- [ ] Message reactions/emojis
- [ ] Web UI/dashboard
- [ ] API for external integrations

## License

MIT
