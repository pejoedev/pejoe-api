# SSH Chat Development Guide

## For Developers

This guide helps you understand, develop, and extend the SSH chat system.

## Development Workflow

### Initial Setup

```bash
# Clone and install
git clone <repo>
cd pejoe-api
npm install

# Generate SSH host key for local testing
mkdir -p secrets
ssh-keygen -t ed25519 -N "" -f ./secrets/ssh_host_ed25519_key
chmod 600 ./secrets/ssh_host_ed25519_key

# Navigate to ssh-edge package
cd apps/ssh-edge
npm install
cd ../..
```

### Running in Development

```bash
# Terminal 1: Watch TypeScript compilation and auto-restart on changes
npm run dev:ssh-edge

# Terminal 2: Connect as a client
ssh test@127.0.0.1 -p 2222
```

## Project Layout

```
src/
├── server.ts       # SSH2 server creation, auth handler
├── session.ts      # Chat session, readline, commands
├── chatCore.ts     # In-memory data: users, history, presence
├── broadcaster.ts  # Event pub/sub abstraction
├── security.ts     # Rate limiter, sanitizer, request denials
├── logger.ts       # Structured logging utility
└── config.ts       # Environment variable configuration
```

## Key Modules & Their Responsibilities

### server.ts
- **Responsibility**: Accept SSH connections, authenticate, allocate sessions
- **Key Functions**:
  - `createSshServer()` - Creates SSH2 server with hostKeys
  - Authentication handler - Public key or password
  - Session handler - Routes to `createChatSession()`
- **Main Events**: `authentication`, `ready`, `session`
- **Dependencies**: ssh2, fs (for host key)

### session.ts
- **Responsibility**: Manage individual user session, command parsing, I/O
- **Key Functions**:
  - `createChatSession(stream, auth)` - Initialize user session
  - Command handlers: /help, /nick, /who, /quit
  - Message input validation and rate limiting
- **Main Events**: `line` (input), `close` (disconnect)
- **Dependencies**: readline, chatCore, broadcaster, security

### chatCore.ts
- **Responsibility**: In-memory data storage and queries
- **Key Functions**:
  - `addUser(sessionId, user)` - Register user and assign nick
  - `removeUser(sessionId)` - Cleanup on disconnect
  - `listUsers()` - Get online user list
  - `setNick(sessionId, desired)` - Change nick with validation
  - `appendMessage(nick, text)` - Store message, enforce HISTORY_LIMIT
  - `getHistory()` - Retrieve all messages
- **Data Structures**:
  - `users` Map: sessionId → {user, nick, connectedAt}
  - `nicks` Map: nick → sessionId (enforce uniqueness)
  - `history` Array: [{id, ts, nick, text}]
- **Dependencies**: uuid, config (for HISTORY_LIMIT)

### broadcaster.ts
- **Responsibility**: Publish/subscribe abstraction for events
- **Key Classes**:
  - `LocalBroadcaster` - Uses Node.js EventEmitter
  - `RedisBroadcaster` - Uses ioredis pub/sub
- **Key Functions**:
  - `initBroadcaster()` - Create instance (local or Redis based on env)
  - `getBroadcaster()` - Get singleton instance
  - `publish(event)` - Send event to all subscribers
  - `subscribe(handler)` - Listen for events, returns unsubscribe fn
- **Event Types**: ChatEvent (join, leave, message, nick)
- **Dependencies**: events (local), ioredis (if Redis), config, logger

### security.ts
- **Responsibility**: Input validation, rate limiting, access control
- **Key Functions**:
  - `sanitizeText(input)` - Strip control chars, allow printable ASCII
  - `makeRateLimiter(opts)` - Token bucket rate limiter per session
  - `denyDangerousRequests(session)` - Reject exec, sftp, x11, forwarding
  - `computeKeyFingerprint(keyData, algo)` - SHA256 fingerprinting
- **Rate Limit Algorithm**: Token bucket with refill rate and burst cap
- **Dependencies**: crypto (for hashing), config (for defaults)

### logger.ts
- **Responsibility**: Structured JSON logging with levels
- **Key Functions**:
  - `error(ctx, msg)` - Log error
  - `warn(ctx, msg)` - Log warning
  - `info(ctx, msg)` - Log info
  - `debug(ctx, msg)` - Log debug
- **Output Format**: `[ISO_TIMESTAMP] LEVEL message {context_json}`
- **Dependencies**: config (for LOG_LEVEL)

### config.ts
- **Responsibility**: Parse and validate environment variables
- **Key Functions**:
  - `getConfig()` - Return Config object with all settings
  - Validation: Fail fast if HOST_KEY_PATH missing in production
  - Defaults: Sensible values for all options
- **Dependencies**: path

## Common Development Tasks

### Adding a New Command

1. **Add command handling in session.ts**:
```typescript
} else if (cmd === 'newcmd') {
  const result = chatCore.doSomething();
  say('Result: ' + result);
}
```

2. **If it modifies state, broadcast via broadcaster**:
```typescript
broadcaster.publish({
  type: 'newtype',
  ts: Date.now(),
  payload: { /* ... */ },
});
```

3. **Handle the event in the subscription**:
```typescript
const unsubscribe = broadcaster.subscribe((event) => {
  // ... existing cases ...
  case 'newtype':
    say(`* ${event.payload.data}`);
    break;
});
```

### Modifying Rate Limit Logic

```typescript
// In security.ts, makeRateLimiter()
// Tokens refill at: (elapsed / perMs) * rate
// Consumed on: limiter.consume(n)
```

Example: Allow 10 msgs per 5 seconds with burst of 20:
```env
RATE_LIMIT_MSGS=10
RATE_LIMIT_WINDOW_MS=5000
RATE_LIMIT_BURST=20
```

### Enabling Redis for Multi-Instance

```bash
# Ensure Redis is running
redis-server

# Set REDIS_URL
export REDIS_URL=redis://localhost:6379

# Start ssh-edge (multiple instances if desired)
npm run dev:ssh-edge

# Start another instance on different port
SSH_PORT=2223 npm run dev:ssh-edge
```

Both instances will broadcast to each other via Redis pub/sub.

### Debugging Tips

**Enable debug logging**:
```bash
LOG_LEVEL=debug npm run dev:ssh-edge
```

**See all events**:
```typescript
// In broadcaster.ts, add before publish:
console.log('[BROADCAST]', ev);
```

**Trace rate limiting**:
```typescript
// In session.ts, after rate limit check:
console.log('[RATE LIMIT]', limiter.remaining(), 'tokens remaining');
```

**Monitor connections**:
```bash
# In another terminal
watch 'lsof -i :2222'
```

## Testing the Implementation

### Unit Testing (Future)
Currently no unit tests are included. Consider adding:
- chatCore: Test user management, nick collision, history cap
- security: Test sanitization, rate limiter
- broadcaster: Test event flow

### Manual Integration Testing
```bash
# Test 1: Single user
ssh test@127.0.0.1 -p 2222
# Type: /help
# Type: hello
# Type: /who
# Type: /quit

# Test 2: Multi-user messaging
# Terminal A
ssh alice@127.0.0.1 -p 2222
# Type: hi from alice

# Terminal B
ssh bob@127.0.0.1 -p 2222
# Type: hi from bob
# Observe alice sees bob's message and vice versa

# Test 3: Rate limiting
ssh alice@127.0.0.1 -p 2222
# Type rapidly: msg1, msg2, msg3, msg4, msg5, msg6, msg7
# Should see "Rate limited" on msg6+

# Test 4: Verify history is in-memory
# - Send messages
# - Kill server (Ctrl+C)
# - Restart (npm run dev:ssh-edge)
# - Connect new user
# - No previous messages shown
```

### Load Testing
```bash
# Use a simple script to stress-test
for i in {1..100}; do
  (ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
      user@127.0.0.1 -p 2222 << EOF
message $i
/quit
EOF
  ) &
done
wait
```

## Code Style & Conventions

### TypeScript Strict Mode
All code uses `strict: true` in tsconfig.json. Requirements:
- Explicit return types on functions
- No implicit `any`
- Proper error handling

### Naming Conventions
- **Constants**: `SCREAMING_SNAKE_CASE`
- **Variables**: `camelCase`
- **Functions**: `camelCase`
- **Types/Interfaces**: `PascalCase`
- **Private fields**: `#privateField` or `_privateField`

### File Exports
- One default export per file (the main class/function)
- Named exports for utilities
- Example:
```typescript
export function sanitizeText(s: string): string { ... }
export function makeRateLimiter(opts): RateLimiter { ... }
```

## Debugging Common Issues

### "SSH connection hangs"
- Ensure `session.on('shell')` is properly routed to `createChatSession()`
- Check stream is readable/writable
- Verify readline is properly initialized

### "Messages not sent"
- Check rate limiter: `limiter.remaining()`
- Verify broadcaster is initialized: `initBroadcaster()` called
- Confirm subscription is active: no unsubscribe called prematurely

### "Nick changes not propagated"
- Verify `broadcaster.publish({ type: 'nick', ... })` is called
- Check subscription handles the 'nick' event
- Ensure both session and client display the change

### "Memory leak on disconnect"
- Ensure `rl.close()` is called on stream close
- Verify `unsubscribe()` is called before cleanup
- Check `chatCore.removeUser()` is called

## Performance Considerations

### Memory
- **Message History**: Each message ~100 bytes average
  - 5000 messages × 100 bytes = ~500 KB
  - Adjust `HISTORY_LIMIT` if memory-constrained
  
- **User Sessions**: Each session ~1 KB overhead
  - 1000 users = ~1 MB

### CPU
- Rate limiter: O(1) per check
- Broadcaster: O(N) per publish (N = subscribed sessions)
- Message append: O(1) amortized

### Bandwidth
- Each broadcast: Bytes = ~100 + message length
- Example: 100 users, 10 msg/sec = ~10 KB/sec per user

## Contributing Guidelines

1. **Branch naming**: `feature/xxx`, `fix/xxx`, `docs/xxx`
2. **Commit messages**: Clear, descriptive
3. **Before commit**:
   ```bash
   npm run lint
   npm run format
   npm run type-check
   ```
4. **Test manually** before submitting PR
5. **Update docs** if adding features

## Useful Commands

```bash
# Build
npm run build:ssh-edge

# Run built version
npm run start:ssh-edge

# Lint
npm run lint

# Format
npm run format

# Type check
npm run type-check

# Clean
rm -rf apps/ssh-edge/dist node_modules

# Full setup from scratch
git clone <repo>
cd pejoe-api
npm install && cd apps/ssh-edge && npm install && cd ../..
mkdir -p secrets
ssh-keygen -t ed25519 -N "" -f ./secrets/ssh_host_ed25519_key
npm run dev:ssh-edge
```

## References

- [ssh2 npm package](https://github.com/mscdex/ssh2)
- [ioredis npm package](https://github.com/luin/ioredis)
- [Node.js readline](https://nodejs.org/api/readline.html)
- [Node.js EventEmitter](https://nodejs.org/api/events.html)

## Questions or Issues?

See:
- **QUICKSTART.md** - Getting started
- **README.md** - Full documentation
- **IMPLEMENTATION.md** - Architecture details
- **src/** - Well-commented source code

Happy coding! 🚀
