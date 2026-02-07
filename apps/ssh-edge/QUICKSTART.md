# SSH Chat Quick Start Guide

## 1. Generate SSH Host Key

```bash
mkdir -p secrets
ssh-keygen -t ed25519 -N "" -f ./secrets/ssh_host_ed25519_key
chmod 600 ./secrets/ssh_host_ed25519_key
```

This creates an ED25519 keypair for the SSH server. **Important**: Do not commit this key to version control (it's in `.gitignore`).

## 2. Install Dependencies

```bash
npm install
cd apps/ssh-edge
npm install
cd ../..
```

## 3. Start the SSH Server

```bash
npm run dev:ssh-edge
```

You should see:
```
SSH Chat Server running!
Connect with: ssh <username>@127.0.0.1 -p 2222
```

## 4. Connect as a Client

In another terminal:

### Option A: Password Authentication (Development Mode)
```bash
ssh test@127.0.0.1 -p 2222
# Password prompt: enter anything (not validated in dev mode)
```

### Option B: SSH Key Authentication
```bash
# If you have an SSH key
ssh -i ~/.ssh/id_ed25519 test@127.0.0.1 -p 2222

# Or if key is in SSH agent:
ssh test@127.0.0.1 -p 2222
```

## 5. Try Chat Commands

Once connected:

```
Welcome to SSH Chat. Type /help

> hello
[10:30] test: hello

> /who
Online users: test

> /nick alice
* nick changed to: alice

> /quit
```

## 6. Test with Multiple Users

Open three terminals:

**Terminal 1** - Start server:
```bash
npm run dev:ssh-edge
```

**Terminal 2** - First user:
```bash
ssh user1@127.0.0.1 -p 2222
# Type: Hello from user 1
# Type: /who
```

**Terminal 3** - Second user:
```bash
ssh user2@127.0.0.1 -p 2222
# Type: Hello from user 2
# Observe user 1's message appears here
```

You'll see:
- Join notifications when users connect
- Real-time message delivery
- User list via `/who`
- Automatic nickname assignment

## 7. Verify In-Memory History

1. Connect and send messages
2. Stop server (Ctrl+C)
3. Start server again (`npm run dev:ssh-edge`)
4. Connect new user
5. **Result**: No previous messages shown (history cleared on restart)

## Production Deployment

Before deploying to production:

1. Set `NODE_ENV=production` - disables password auth
2. Generate a new SSH host key and secure it
3. Configure `HOST_KEY_PATH` to point to the secure location
4. Use SSH key authentication exclusively
5. Optional: Configure Redis for multi-instance deployment
6. Optional: Set up systemd service or Docker container

See [README.md](./README.md) for full documentation.

## Troubleshooting

### "Permission denied (publickey,password)"
- **Dev mode**: Ensure `NODE_ENV` is not `production` and `ALLOW_PASSWORD_DEV` is `true`
- **Key auth**: Ensure your SSH key is in the agent or use `-i` to specify it

### "Connection refused"
- Check server is running: `npm run dev:ssh-edge`
- Verify port 2222 is available: `lsof -i :2222`

### "Cannot read host key"
- Ensure `secrets/ssh_host_ed25519_key` exists
- Run: `mkdir -p secrets && ssh-keygen -t ed25519 -N "" -f ./secrets/ssh_host_ed25519_key`

### See only my messages, not others
- Ensure multiple users are connected: ask them to join
- Check `/who` shows multiple users
- Messages are only sent to users connected *after* you sent them (no backlog sharing per session)

## Environment Variables

Create `.env.example` copy:
```bash
cp apps/ssh-edge/.env.example .env
```

Then customize as needed. Most common:

```env
SSH_PORT=2222                 # Change SSH port
HISTORY_LIMIT=1000           # Keep fewer messages in memory
LOG_LEVEL=debug              # See debug logs
NODE_ENV=production          # Disable password auth
```

See [.env.example](./.env.example) for all options.

## Next Steps

- Read [README.md](./README.md) for full architecture and features
- Deploy using systemd or Docker (see README)
- Enable Redis for multi-instance deployment
- Monitor logs for user activity

Happy chatting! 🎉
