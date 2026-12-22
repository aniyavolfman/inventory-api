# 01: Create the first Administrator and log in

Status: ready-for-agent
Blocked by: None (can start immediately)
Spec: [Employee authentication](../spec.md)

## What to build

A server operator creates an Administrator with a command on the server. That Administrator logs in, gets a seven-day Session in a cookie and sees their own details. Every other endpoint, including any added later, requires a Session; only the health check and login are public.

## Acceptance criteria

First Administrator:

- [ ] `npm run admin:create` asks for a username, a full name and a password, and creates an Administrator in the configured database. The password is asked twice and is not shown.
- [ ] The command works when Administrators already exist, and fails with a clear message on invalid data or a taken username.
- [ ] Username, full name and password follow the rules in the spec. The username is stored in lower case.
- [ ] A generated migration adds the `employees` and `sessions` tables as described in the spec. The database accepts only the two Roles.

Login and Session:

- [ ] `POST /login` with correct credentials returns `200` with the Employee and sets the `session` cookie with the attributes from the spec. The username works in any letter case.
- [ ] No response contains the password hash. The database contains neither the raw password nor the raw token.
- [ ] An unknown username and a wrong password return the same `401` response, and both cost one password hash.
- [ ] `GET /me` returns the current Employee.
- [ ] A Session stops working seven days after login, and use does not extend it.
- [ ] Deleting a Session row from the database revokes access.
- [ ] A second login does not end the first Session.
- [ ] A successful login deletes expired Sessions and keeps valid ones.

Default protection:

- [ ] `GET /health` works without a Session, and its existing tests pass unchanged.
- [ ] Without a valid Session, any other path returns `401`, including unknown paths and requests with a malformed body. With a Session, an unknown path returns `404`. The existing `404` test is updated.
- [ ] Route handlers behind the check can read the current Employee.
- [ ] Malformed JSON sent to `POST /login` returns `400`, as do missing, invalid or unknown fields.

Tests and docs:

- [ ] Tests use the HTTP seam. The function behind `admin:create` is tested by logging in with the Administrator it creates.
- [ ] The README covers first-time setup, `admin:create`, the new endpoints and the HTTPS requirement, and no longer says that the project has no tables.
- [ ] No new dependencies.
