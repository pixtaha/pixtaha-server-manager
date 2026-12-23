# Suggestions (written down, not built)

- Per-server enrollment tokens (one-time, expiring) instead of one shared report token.
- Client role: a client signs in and sees only their own servers (isolation in the database).
- Server-side mute with an end time that the Telegram alert flow respects.
- Fallback alert from n8n when the alert database itself is unreachable.
- Cache `sm_auth session_get` for a few seconds per session to cut one RPC from every 5 s poll.
- Shrink `sm_fleet`: return a summary instead of each server's full payload.
- Arabic UI as a second locale.
