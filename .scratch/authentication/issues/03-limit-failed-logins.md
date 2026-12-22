# 03: Limit failed logins

Status: ready-for-agent
Blocked by: 01
Spec: [Employee authentication](../spec.md)

## What to build

Password guessing is limited. After 10 failed logins for one username within 15 minutes, login for that username is refused until the window ends.

## Acceptance criteria

- [ ] After 10 failed attempts for a username, the next attempt returns `429`, even with the correct password.
- [ ] The `429` response has a `Retry-After` header with the seconds left in the window.
- [ ] The window starts at the first failed attempt. After 15 minutes, login works again.
- [ ] A successful login resets the counter.
- [ ] Attempts with different letter case count toward the same username.
- [ ] An unknown username is limited in the same way as an existing one.
- [ ] A blocked username does not affect login for other usernames or Sessions that already exist.
- [ ] Parallel attempts cannot pass the limit: an attempt is counted before the password is verified.
- [ ] Counters are kept in memory, and expired ones are removed.
- [ ] Tests control time with a fake clock.
- [ ] The README describes the limit and says that a restart resets it.
