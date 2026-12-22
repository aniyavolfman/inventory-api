# Employee authentication

Status: ready-for-agent

## Problem Statement

The API tracks the movement of materials in a warehouse, but it does not know who calls it. Anyone who can reach it can use every endpoint, and new endpoints would be open by default. The warehouse needs only its own Employees to have access, needs Administrators to manage those Employees, and needs a way to revoke access at once.

## Solution

An Employee logs in with a username and a password and gets a Session that lasts seven days. Every endpoint except the health check and login requires a Session, including endpoints added later. Each Employee has one Role: Administrator or Storekeeper. Administrators manage Employees through the API. The first Administrator is created with a command on the server.

## User Stories

### Logging in and out

1. As an Employee, I want to log in with my username and password, so that I can use the API.
2. As an Employee, I want my username to work in any letter case, so that a capital letter does not stop me from logging in.
3. As an Employee, I want to stay logged in for seven days, so that I do not enter my password on every shift.
4. As an Employee, I want to be logged in on several devices at once, so that a login on one does not log me out of another.
5. As an Employee, I want to log out, so that nobody else can continue my Session on a shared device.
6. As an Employee, I want logout to end only the current Session, so that my other devices keep working.
7. As an Employee, I want a clear response when my Session is missing or expired, so that I know to log in again.
8. As an Employee, I want to see my own details and Role, so that I can check who I am logged in as.

### Passwords

9. As an Employee, I want to change my own password, so that the Administrator who set it no longer knows it.
10. As an Employee, I want a password change to require my current password, so that someone at my unlocked device cannot take over my access.
11. As an Employee, I want a password change to end my other Sessions, so that anyone who used my old password loses access.
12. As an Employee, I want to stay logged in on the current device after a password change, so that my work is not interrupted.
13. As an Employee, I want to use a long phrase without mandatory digits or symbols, so that my password is easy to remember.
14. As an Employee, I want an Administrator to set a new password for me when I forget mine, so that I can get back in.

### Managing Employees

15. As an Administrator, I want to create an Employee with a username, full name, Role and initial password, so that a new colleague can start work.
16. As an Administrator, I want a clear error when a username is taken, so that I can choose another one.
17. As an Administrator, I want to see all Employees, including Deactivated Employees, so that I know who has access and who had it.
18. As an Administrator, I want to correct an Employee's full name, so that records show the right person.
19. As an Administrator, I want to change an Employee's Role, so that their rights match their job.
20. As an Administrator, I want a Role change to apply from the next request, so that removed rights stop working at once.
21. As an Administrator, I want to deactivate an Employee who leaves, so that they lose access immediately on every device.
22. As an Administrator, I want a Deactivated Employee to stay on record, so that future records of material movements keep their author.
23. As an Administrator, I want to activate a Deactivated Employee again, so that a returning colleague keeps the same username.
24. As an Administrator, I want setting a new password for an Employee to end all their Sessions, so that a leaked password stops being useful.
25. As an Administrator, I want the API to refuse to remove the last active Administrator, so that the warehouse cannot lock itself out.

### Roles

26. As a Storekeeper, I want to use every endpoint that is not reserved for Administrators, so that I can do my job.
27. As an Administrator, I want to do everything a Storekeeper can, so that I do not need a second login.
28. As an Administrator, I want Storekeepers to be refused on Employee management, so that they cannot grant themselves rights.

### Operating the server

29. As a server operator, I want to create the first Administrator with a command, so that an empty database does not need an open endpoint or a default password.
30. As a server operator, I want the command to work when Administrators already exist, so that I can restore access if the only one forgets the password.
31. As a server operator, I want to type the password without it being shown, so that it does not end up on the screen or in the shell history.
32. As a server operator, I want the health check to work without a Session, so that monitoring needs no credentials.
33. As a server operator, I want to revoke a Session by deleting it from the database, so that I can cut access without other tools.
34. As a server operator, I want a copy of the database file not to contain usable Session tokens or readable passwords, so that a leaked backup does less harm.
35. As a server operator, I want expired Sessions to be removed automatically, so that the database does not grow without limit.
36. As a server operator, I want password guessing to be limited, so that an attacker cannot try passwords without end.
37. As a server operator, I want failed logins not to reveal whether a username exists, so that an attacker cannot collect usernames.

### Developing the API

38. As a developer, I want new endpoints to require a Session by default, so that I cannot leave one open by mistake.
39. As a developer, I want to mark an endpoint as Administrator-only explicitly, so that the restriction is visible in the code.
40. As a developer, I want protected endpoints to know the current Employee, so that later features can record who did what.

## Implementation Decisions

### Access rules

- Only `GET /health` and `POST /login` are public. There is no registration endpoint.
- One authentication check runs after the public routes and before all other routes and the not-found handler. A new route is therefore protected without extra work.
- A request without a valid Session gets `401` on any other path, including unknown paths. A request with a Session gets `404` on an unknown path.
- The authentication check runs before the request body is parsed on protected routes.
- The check loads the Session and the Employee from the database on every request and makes the Employee available to route handlers. Role changes and deactivation therefore apply from the next request.
- Protected endpoints are open to both Roles by default. Administrator-only endpoints use an explicit guard, which returns `403` to a Storekeeper.

### Sessions

- See ADR 0001 for database sessions instead of JWT.
- Login creates a random token of at least 256 bits from a cryptographic generator. The database stores only its SHA-256 hash; the raw token exists only in the cookie.
- A Session lives exactly seven days from login and is never extended. Expiry is checked on every request.
- Deleting the Session row revokes the token.
- An Employee can have any number of Sessions. A new login does not touch their existing valid Sessions.
- Each successful login deletes all expired Sessions. There is no background job.
- The cookie is named `session` and has `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/` and a seven-day maximum age. `Secure` is always set, with no switch to turn it off.
- Logout deletes the current Session and clears the cookie.

### API contract

| Endpoint                      | Access        | Action                                         | Success                   |
| ----------------------------- | ------------- | ---------------------------------------------- | ------------------------- |
| `POST /login`                 | Public        | Create a Session and set the cookie            | `200`, Employee           |
| `POST /logout`                | Both Roles    | Delete the current Session                     | `204`                     |
| `GET /me`                     | Both Roles    | Return the current Employee                    | `200`, Employee           |
| `PUT /me/password`            | Both Roles    | Change own password                            | `204`                     |
| `GET /employees`              | Administrator | List all Employees, including deactivated ones | `200`, array of Employees |
| `POST /employees`             | Administrator | Create an Employee                             | `201`, Employee           |
| `PATCH /employees/:id`        | Administrator | Change `fullName`, `role` or `active`          | `200`, Employee           |
| `PUT /employees/:id/password` | Administrator | Set a new password                             | `204`                     |

- Request bodies are JSON:
  - `POST /login`: `username`, `password`
  - `PUT /me/password`: `currentPassword`, `newPassword`
  - `POST /employees`: `username`, `fullName`, `role`, `password`
  - `PATCH /employees/:id`: at least one of `fullName`, `role`, `active`
  - `PUT /employees/:id/password`: `password`
- An Employee in a response has `id`, `username`, `fullName`, `role`, `active` and `createdAt` (ISO 8601). The password hash is never returned.
- Role values are `administrator` and `storekeeper`.
- Errors keep the existing format, `{"error": "<message>"}`:

| Status | Meaning                                                              |
| ------ | -------------------------------------------------------------------- |
| `400`  | Invalid data, unknown fields or malformed JSON                       |
| `401`  | No valid Session, or login failed                                    |
| `403`  | Role not sufficient, or wrong current password in `PUT /me/password` |
| `404`  | Unknown path or Employee                                             |
| `409`  | Username taken, or the change would leave no active Administrator    |
| `429`  | Too many failed logins; includes `Retry-After`                       |

- Malformed JSON currently reaches the general error handler and would return `500`. The error handling must map it to `400`.

### Schema

- `employees`: `id` (auto-increment integer, primary key), `username` (unique), `full_name`, `role`, `password_hash`, `active` (default true), `created_at`. A database check limits `role` to the two allowed values.
- `sessions`: `token_hash` (primary key), `employee_id` (foreign key to `employees`), `expires_at`.
- The tables are added with a generated migration, which the server applies at startup as it does today.

### Employees

- A username has 3 to 32 characters: Latin letters, digits, `.`, `_` and `-`. It is stored in lower case, compared in lower case and cannot be changed after creation.
- `fullName` is required, is trimmed, and has 1 to 100 characters.
- Employees are never deleted. Deactivation deletes all their Sessions and blocks login. The username stays taken. Activation restores login with the existing password.
- The API refuses, with `409`, to deactivate the last active Administrator or change their Role. This also applies to Administrators changing themselves. The check and the change happen in one transaction.

### Passwords

- A password has 15 to 128 characters, with no composition rules. It is never trimmed or changed.
- Passwords are hashed with `scrypt` from the Node.js standard library, with a random salt per password. The parameters follow the current OWASP recommendation, to be checked during implementation, and are stored with the hash so that they can be raised later. Hashing is asynchronous so that it does not block the server.
- Changing one's own password deletes that Employee's other Sessions and keeps the current one.
- When an Administrator sets a password through `PUT /employees/:id/password`, all Sessions of that Employee are deleted, including the Administrator's own if they target themselves.
- The new password hash and the Session deletion are saved in one transaction.
- The initial password is set by an Administrator. The Employee is not forced to change it.

### Login protection

- An unknown username, a wrong password and a Deactivated Employee produce the same `401` response. An unknown username still costs one password hash, so that response time does not reveal it.
- After 10 failed attempts for one username within 15 minutes, login for that username returns `429` until the window ends, even with the correct password. The window starts at the first failed attempt.
- An attempt is counted before the password is verified, so that parallel requests cannot pass the limit. A successful login resets the counter.
- Unknown usernames are counted in the same way.
- Counters live in the server's memory and expired ones are removed.
- The Employee's active state is checked again after password verification, in the same step that creates the Session, because verification is asynchronous.

### First Administrator

- An npm script, `admin:create`, asks for a username, a full name and a password, and creates an Administrator in the configured database. The password is asked twice and is not shown.
- It applies the same validation rules as the API and fails with a clear message if the username is taken.
- It works whether or not Administrators already exist.
- The logic that creates the Administrator is a function separate from the terminal prompts, so that it can be tested.

### Other

- No new dependencies. The cookie header is parsed by a small internal function and request data is validated by hand.
- The README is updated with the new endpoints, the `admin:create` script, first-time setup and the HTTPS requirement. Its statement that the project has no tables or business endpoints is corrected.

## Testing Decisions

- A good test checks behavior visible from outside: status, body, cookie, and what a later request can do. It does not check internal functions, middleware order or the exact SQL.
- **Main seam: HTTP.** Tests send requests to the app created with an in-memory database, as the existing health and app tests do. This covers all endpoints, both Roles, Session expiry, login protection and the last Administrator rule.
- **Second seam: the function behind `admin:create`.** A test calls it and then logs in through `POST /login`. HTTP tests also use it to create their first Administrator.
- Time-dependent behavior (seven-day expiry, 15-minute window) is tested with a fake clock.
- One group of tests checks the default protection: unknown paths and every protected endpoint return `401` without a Session.
- What cannot be seen over HTTP may be checked in the database directly: the raw token and password are not stored, expired Sessions are removed, and deleting a Session row revokes access.
- `Secure` cookies are not returned by a cookie-aware test client over plain HTTP, so tests set the `Cookie` header themselves.
- The existing test that expects `404` for an unknown path changes: `401` without a Session, `404` with one. The existing health tests stay as they are.
- The hidden password prompt is checked by hand.

## Out of Scope

- Public registration and invitation codes
- Multi-factor authentication
- Password reset by email
- A list of common or compromised passwords
- A forced password change at first login
- A log of logins and failed attempts
- Viewing or ending individual Sessions of other Employees through the API
- Pagination of the Employee list
- CORS and support for a browser client on another site
- Changing a username or deleting an Employee
- Permissions beyond the two Roles

## Further Notes

- Production must run over HTTPS. Over plain HTTP the `Secure` cookie is not sent back and passwords travel unencrypted. `http://localhost` works with curl 7.79 or later.
- There is no client application yet. The API is called with tools such as curl and Postman, and by tests.
- Accepted risks:
  - Skipping the list of common passwords deviates from NIST SP 800-63B-4. The 15-character minimum and the login limit reduce the risk.
  - A server restart resets the failed-login counters.
  - Anyone who knows a username can block its login for 15 minutes at a time.
  - An Administrator knows an Employee's initial password until the Employee changes it.
