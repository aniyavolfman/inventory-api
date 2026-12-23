# inventory-api

API for tracking the movement of materials in a warehouse. Built with TypeScript, Express and Drizzle on a SQLite file.

Employees log in with a username and a password. They keep a list of the Materials in the warehouse, record what comes in and goes out, and see the current Stock and its history.

## Setup

Requires Node.js 22.17 or later.

Install the dependencies, create the first Administrator and start the server:

```sh
npm install
npm run admin:create
npm run dev
```

Check that the server works, then log in and see your own details:

```sh
curl -i http://localhost:3000/health
curl -i -c cookies.txt --json '{"username":"<username>","password":"<password>"}' http://localhost:3000/login
curl -i -b cookies.txt http://localhost:3000/me
```

`cookies.txt` gives access to your Session, so delete it afterwards. The `Secure` cookie works over `http://localhost` with curl 7.79 or later, and `--json` needs curl 7.82 or later.

### Creating an Administrator

`npm run admin:create` asks for the data of a new Administrator and saves it in the configured database. It also works when Administrators already exist. The rules are:

- Username: 3 to 32 characters: Latin letters, digits, `.`, `_` and `-`. It is stored in lower case and works in any letter case.
- Full name: 1 to 100 characters.
- Password: 15 to 128 characters of any kind. It is asked twice and is not shown.

## Roles

Each Employee has exactly one Role:

- **Administrator** (`administrator`) manages Employees and can also do everything a Storekeeper can.
- **Storekeeper** (`storekeeper`) can use every endpoint that is not reserved for Administrators.

## Endpoints

| Endpoint                          | Access        | Action                                                                | Success                   |
| --------------------------------- | ------------- | --------------------------------------------------------------------- | ------------------------- |
| `GET /health`                     | Public        | Check the server and the database                                     | `200`                     |
| `POST /login`                     | Public        | Log in with `username` and `password`                                 | `200`, Employee           |
| `POST /logout`                    | Session       | End the current Session and clear the cookie                          | `204`                     |
| `GET /me`                         | Session       | Return the current Employee                                           | `200`, Employee           |
| `PUT /me/password`                | Session       | Change own password with `currentPassword` and `newPassword`          | `204`                     |
| `GET /employees`                  | Administrator | List all Employees                                                    | `200`, array of Employees |
| `POST /employees`                 | Administrator | Create an Employee with `username`, `fullName`, `role` and `password` | `201`, Employee           |
| `PATCH /employees/:id`            | Administrator | Change any of `fullName`, `role` and `active`                         | `200`, Employee           |
| `PUT /employees/:id/password`     | Administrator | Set a new `password` for an Employee                                  | `204`                     |
| `GET /materials`                  | Session       | List all Materials, ordered by SKU                                    | `200`, array of Materials |
| `POST /materials`                 | Session       | Create a Material with `sku`, `name` and `unit`                       | `201`, Material           |
| `PATCH /materials/:id`            | Session       | Change any of `sku`, `name` and `unit`                                | `200`, Material           |
| `POST /materials/:id/receipts`    | Session       | Record a Receipt with `quantity` and an optional `comment`            | `201`, Movement           |
| `POST /materials/:id/withdrawals` | Session       | Record a Withdrawal with `quantity` and an optional `comment`         | `201`, Movement           |
| `GET /materials/:id/movements`    | Session       | List all Movements of a Material, newest first                        | `200`, array of Movements |

Every path except `GET /health` and `POST /login` requires a Session and returns `401` without one, including unknown paths. An endpoint with the access "Session" is open to both Roles. An endpoint with the access "Administrator" returns `403` to a Storekeeper.

A login sets the `session` cookie. The Session ends seven days after login, and using it does not extend it. An Employee can have several Sessions at the same time. To revoke a Session, delete its row from the `sessions` table.

A logout does not end the Employee's other Sessions. When Employees change their own password, all their Sessions except the current one end. When an Administrator sets a password for an Employee, all Sessions of that Employee end.

An Employee in a response looks like this:

```json
{
  "id": 1,
  "username": "anna.k",
  "fullName": "Anna Kovalenko",
  "role": "administrator",
  "active": true,
  "createdAt": "2026-01-01T08:00:00.000Z"
}
```

Errors have the form `{"error": "<message>"}`. `POST /login` returns `400` for invalid data or malformed JSON, and the same `401` for an unknown username, a wrong password and a Deactivated Employee. After too many failed logins it returns `429`, see [Login limit](#login-limit). `PUT /me/password` returns `400` for invalid data, malformed JSON or a new password that breaks the password rules, and `403` for a wrong current password. `POST /employees` returns `400` for invalid data or malformed JSON, and `409` for a username that is already taken in any letter case. Its rules for the username, full name and password are the same as in [`admin:create`](#creating-an-administrator). `PATCH /employees/:id` returns `400` for invalid data, unknown fields or malformed JSON, `404` for an unknown Employee, and `409` if no active Administrator would remain. A username cannot be changed. `PUT /employees/:id/password` returns `400` for invalid data, malformed JSON or a password that breaks the password rules, and `404` for an unknown Employee.

`GET /health` returns `200 {"status":"ok"}` when the server and the database work, and `503 {"status":"error"}` when the database does not respond.

### Materials

A Material is a kind of thing kept in the warehouse. In a response it looks like this:

```json
{
  "id": 1,
  "sku": "BOLT-M8",
  "name": "Bolt M8",
  "unit": "pcs",
  "stock": 500,
  "createdAt": "2026-01-01T08:00:00.000Z"
}
```

`stock` is the quantity in the warehouse now, counted in the `unit`. It is computed from the Movements of the Material and cannot be set directly. A Material without Movements has a `stock` of 0.

`POST /materials` needs all three fields:

- `sku`: 1 to 32 characters: Latin letters, digits, `.`, `_`, `-` and `/`. It is stored and returned in upper case. Spaces are an error, also at the start and the end.
- `name`: 1 to 100 characters in any language. Spaces at the start and the end are removed. Several Materials can have the same name.
- `unit`: one of `pcs`, `kg`, `g`, `l`, `ml`, `m` and `cm`, in exactly this letter case.

It returns `400` for invalid data, a missing or unknown field or malformed JSON, and `409` for an SKU that is already taken in any letter case.

`PATCH /materials/:id` needs at least one of `sku`, `name` and `unit`, with the same rules. The Material keeps its Movements and Stock. The `unit` can change only while the Material has no Movements, so that recorded quantities keep their meaning. Sending the current `unit` or the Material's own `sku` is always allowed.

It returns `400` for invalid data, an empty body, an unknown field or malformed JSON, and `404` for an unknown Material. It returns `409` for an SKU that another Material has in any letter case, and for a new `unit` when the Material has Movements. A refused request changes nothing, also when its other fields are valid.

### Movements

A Movement is a permanent record of a quantity of one Material that entered or left the warehouse. A Receipt brings a quantity in, so the Stock grows. A Withdrawal takes a quantity out for any reason, including use, damage and loss, so the Stock falls. In a response a Movement looks like this:

```json
{
  "id": 1,
  "type": "receipt",
  "quantity": 500,
  "comment": "From the supplier",
  "createdAt": "2026-01-01T08:00:00.000Z",
  "employee": {
    "id": 1,
    "username": "anna.k",
    "fullName": "Anna Kovalenko"
  }
}
```

`POST /materials/:id/receipts` and `POST /materials/:id/withdrawals` take the same fields:

- `quantity`: a whole number from 1 to 1,000,000, in the Unit of the Material. A string is an error.
- `comment`: optional, a string of up to 500 characters. Spaces at the start and the end are removed. A missing or blank comment is returned as `null`.

The server sets the time and records the current Employee as the author, so a body with either is an error. Both endpoints return `400` for invalid data, a missing or unknown field or malformed JSON, and `404` for an unknown Material.

A Withdrawal can take at most the current Stock. A larger one returns `409` with the Stock and the Unit, for example `{"error":"Only 7 pcs in stock"}`, and nothing is recorded.

`GET /materials/:id/movements` returns the history of one Material. It is an empty array for a Material without Movements, and the endpoint returns `404` for an unknown Material. The history shows the current full name of each author, and it keeps the Movements of Deactivated Employees. No endpoint changes or deletes a Movement.

To correct a mistaken Movement, record the opposite one with the reason in the comment. For example, if you recorded a Receipt of 50 instead of 5, record a Withdrawal of 45. If you recorded a Withdrawal by mistake, record a Receipt of the same quantity. Both Movements stay in the history.

To start with Materials that are already in the warehouse, create each Material, count it, and record the quantity as a Receipt, for example with the comment "Initial count".

### Changing and deactivating Employees

`PATCH /employees/:id` needs at least one of `fullName`, `role` and `active`. A Role change applies from the Employee's next request, without a new login.

To deactivate an Employee, send `{"active":false}`. This ends all their Sessions at once, and they can no longer log in. A Deactivated Employee stays in `GET /employees`, and their username stays taken. To activate them again, send `{"active":true}`. They can then log in with their existing password, but their old Sessions do not come back.

At least one active Administrator must always remain. The API refuses to deactivate the last one or change their Role, also when they change themselves.

### Forgotten and leaked passwords

If an Employee forgets their password, or it leaks, an Administrator sets a new one with `PUT /employees/:id/password` and `{"password":"<new password>"}`. The `id` is in `GET /employees`. This ends all Sessions of the Employee at once, and they log in with the new password. They can then choose their own password with `PUT /me/password`. A new password does not activate a Deactivated Employee, and it does not lift the [login limit](#login-limit).

Administrators can also set their own password this way. They then lose their current Session too and must log in again.

If the only Administrator forgets their password:

1. On the server, run `npm run admin:create` to create another Administrator. Choose a new username, because the old one stays taken.
2. Log in as the new Administrator.
3. Set a new password for the old Administrator with `PUT /employees/:id/password`.
4. If you do not need the new Administrator any more, log in as the old one and deactivate the new one.

### Login limit

After 10 failed logins for one username within 15 minutes, `POST /login` returns `429` for that username until the window ends, even with the correct password. The window starts at the first failed login. The `Retry-After` header has the seconds left. A successful login resets the counter.

The limit works the same for usernames that do not exist. It does not affect other usernames or existing Sessions.

The counters are kept in the server's memory, so a restart resets them.

## HTTPS

Production must run over HTTPS, for example behind a reverse proxy. Over plain HTTP, clients do not send the `Secure` session cookie back, and passwords travel unencrypted.

## Configuration

The defaults work without any setup. To change them, copy `.env.example` to `.env`.

| Variable        | Default               | Meaning                          |
| --------------- | --------------------- | -------------------------------- |
| `PORT`          | `3000`                | Port the HTTP server listens on  |
| `DATABASE_PATH` | `./data/inventory.db` | Path to the SQLite database file |

The server creates the database file and its directory at the first start.

## Scripts

| Command                | What it does                                          |
| ---------------------- | ----------------------------------------------------- |
| `npm run dev`          | Start the server and restart it on changes            |
| `npm run build`        | Compile to `dist/`                                    |
| `npm start`            | Start the compiled server                             |
| `npm test`             | Run the tests                                         |
| `npm run typecheck`    | Check types                                           |
| `npm run lint`         | Check code style and formatting                       |
| `npm run format`       | Fix formatting and apply safe lint fixes              |
| `npm run db:generate`  | Create a migration from changes in `src/db/schema.ts` |
| `npm run db:migrate`   | Apply pending migrations without starting the server  |
| `npm run admin:create` | Create an Administrator                               |

## Migrations

The server applies pending migrations at startup. A failed migration stops the startup, so stop the server and copy the database file before you update.
