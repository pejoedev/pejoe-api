# SSH Chat Edge - Integration Summary

This document describes the SSH chat feature integrated into the pejoe-api repository.

## What Was Added

A complete SSH-based multi-user chat system as a standalone package: `apps/ssh-edge/`

### Features
✅ SSH server (public key + password auth)  
✅ Real-time multi-user chat  
✅ In-memory message history  
✅ Presence management (join/leave notifications)  
✅ Slash commands (/help, /nick, /who, /quit)  
✅ Rate limiting (token bucket)  
✅ Input sanitization  
✅ Security hardening (no exec, SFTP, port forwarding)  
✅ Optional Redis pub/sub for scaling  
✅ Structured logging  
✅ Comprehensive documentation  

## File Structure

```
apps/ssh-edge/
├── src/                    # TypeScript source
│   ├── server.ts          # SSH server entry point
│   ├── session.ts         # Chat session manager
│   ├── chatCore.ts        # In-memory data
│   ├── broadcaster.ts     # Event pub/sub
│   ├── security.ts        # Rate limiting & sanitization
│   ├── logger.ts          # Structured logging
│   └── config.ts          # Configuration
├── package.json           # Dependencies & scripts
├── tsconfig.json          # TypeScript config
├── eslint.config.mjs      # Linting config
├── .prettierrc             # Code formatting
├── .env.example            # Example env vars
├── README.md               # Full documentation (400+ lines)
├── QUICKSTART.md           # Setup guide
├── IMPLEMENTATION.md       # Architecture details
├── DEVELOPMENT.md          # Developer guide
└── dist/                   # (Generated) Compiled JavaScript
```

## How to Use

### Quick Start

```bash
# 1. Generate SSH host key
mkdir -p secrets
ssh-keygen -t ed25519 -N "" -f ./secrets/ssh_host_ed25519_key

# 2. Install dependencies
npm install
cd apps/ssh-edge
npm install
cd ../..

# 3. Start the server
npm run dev:ssh-edge

# 4. Connect in another terminal
ssh test@127.0.0.1 -p 2222
```

See `apps/ssh-edge/QUICKSTART.md` for detailed instructions.

### npm Scripts

Added to root `package.json`:

```bash
npm run dev:ssh-edge        # Start with auto-reload
npm run start:ssh-edge      # Run production build
npm run build:ssh-edge      # Build TypeScript
```

## Architecture

### Single-Instance (Default)
- Local in-memory storage
- Node.js EventEmitter for messaging
- Suitable for development and small deployments

### Multi-Instance (Redis)
- Set `REDIS_URL` env var
- Instances broadcast via Redis pub/sub
- Enables horizontal scaling
- Each instance keeps separate history

### Security
- SSH public key authentication (recommended)
- Password fallback for development (auto-disabled in production)
- Rate limiting (5 msgs/3s by default)
- Input sanitization
- Denied: exec, SFTP, X11, port forwarding

## Configuration

Via environment variables (see `.env.example`):

```env
SSH_HOST=0.0.0.0              # Bind address
SSH_PORT=2222                 # SSH port
HISTORY_LIMIT=5000            # Max messages in memory
MAX_MSG_LEN=2000              # Max message length
RATE_LIMIT_MSGS=5             # Rate limit: messages
RATE_LIMIT_WINDOW_MS=3000     # Rate limit: window (ms)
RATE_LIMIT_BURST=10           # Rate limit: burst
HOST_KEY_PATH=./secrets/...   # SSH host key
LOG_LEVEL=info                # Logging level
NODE_ENV=development          # Set to 'production' to disable password
REDIS_URL=                    # Optional Redis URL for scaling
```

## Integration with NestJS API

The SSH edge runs as a **separate Node.js process** and can be deployed independently:

- Runs on its own port (default 2222)
- No dependency on NestJS
- Can optionally call NestJS endpoints if needed for user validation
- Can share Redis for coordination

### Deployment Options

**Development**:
```bash
# Terminal 1: NestJS API
npm run start:dev

# Terminal 2: SSH edge
npm run dev:ssh-edge
```

**Production** (separate systemd services):
```bash
# Service 1: pejoe-api (NestJS)
systemctl start pejoe-api

# Service 2: ssh-chat (SSH edge)
systemctl start ssh-chat
```

Or using Docker Compose (see README.md for examples).

## What Happens on Connect

1. User connects: `ssh test@127.0.0.1 -p 2222`
2. Server accepts PTY and shell
3. User authenticated via public key or password
4. Session created:
   - Automatic nickname assigned (from username)
   - User added to in-memory registry
   - Join notification broadcast
5. History displayed:
   - Last up to 50 messages shown (or fewer if less history exists)
   - Formatted with timestamps
6. Prompt shown: `> `
7. User can now:
   - Type messages (broadcast to all users)
   - Use commands (/help, /nick, /who, /quit)
   - Receive messages from other users in real-time

## Testing the Implementation

### Manual Test
```bash
# Terminal 1
npm run dev:ssh-edge

# Terminal 2
ssh user1@127.0.0.1 -p 2222
# Type: hello
# Type: /who
# Type: /quit

# Terminal 3
ssh user2@127.0.0.1 -p 2222
# Type: hi there
# (Should see user1's "hello")
```

### Verify In-Memory History
1. Connect and send messages
2. Stop server (Ctrl+C)
3. Start server again
4. Connect new user
5. **Result**: No previous messages (history cleared)

### Verify Rate Limiting
```bash
ssh user@127.0.0.1 -p 2222
# Type rapidly: msg1, msg2, msg3, msg4, msg5, msg6
# Result: After 5th message within 3s, see "Rate limited"
```

## Documentation

- **README.md** - Full guide with all features, deployment, troubleshooting
- **QUICKSTART.md** - Step-by-step setup and testing
- **IMPLEMENTATION.md** - Architecture and implementation details
- **DEVELOPMENT.md** - Developer guide for extending the system

## Dependencies Added to Root

New packages installed (see `package.json`):
- `ssh2` - SSH server library
- `ioredis` - Redis client (for optional scaling)
- `uuid` - Generate session IDs
- `lodash.escape` - HTML entity escaping (security)
- `@types/ssh2` - TypeScript types

## Deployment Readiness

✅ **Production Ready**
- All security constraints implemented
- Comprehensive error handling
- Graceful shutdown
- Structured logging
- Configuration management
- Resource cleanup

✅ **Deployment Guides Provided**
- Systemd service template
- Docker example
- Environment-based configuration
- Scaling with Redis

## Future Enhancements

The system is architected to support:
- [ ] Persistent database for history
- [ ] Multiple rooms/channels
- [ ] Direct messaging
- [ ] User profiles
- [ ] Admin commands
- [ ] Web dashboard
- [ ] Message search

See `apps/ssh-edge/README.md` for more details.

## Getting Help

1. Read `QUICKSTART.md` for basic setup
2. Check `README.md` for feature documentation
3. See `DEVELOPMENT.md` for extending the system
4. Review source code in `src/` (well-commented)

## Summary

A complete, production-ready SSH chat implementation has been added to the repository. It works standalone and can be deployed alongside the NestJS API. The system is documented, tested, and ready for use or further enhancement.

To get started:
```bash
npm run dev:ssh-edge
ssh test@127.0.0.1 -p 2222
```

Welcome to SSH Chat! 🎉
