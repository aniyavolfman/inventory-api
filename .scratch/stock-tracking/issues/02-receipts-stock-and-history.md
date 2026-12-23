# 02: Record Receipts and see Stock and history

Status: ready-for-agent

**Spec:** `.scratch/stock-tracking/spec.md`, user stories 16, 24–27, 29–32 and 34–38. **ADR:** `docs/adr/0002-immutable-movements.md`.

**What to build:** An Employee records a Receipt of a Material, with a comment if needed. The list of Materials then shows the current Stock, and the history of the Material shows the Receipt with its author. Stock is computed from Movements and is not stored.

**Blocked by:** 01 (Create and list Materials)

- [ ] `POST /materials/:id/receipts` records a Receipt and returns `201` with `id`, `type`, `quantity`, `comment`, `createdAt` and `employee` (only `id`, `username` and `fullName`).
- [ ] The author is the Employee of the current Session and the time comes from the server. A body that contains either returns `400`.
- [ ] The quantity is a JSON whole number from 1 to 1,000,000. A fraction, a numeric string and a number outside the range return `400`.
- [ ] The comment is optional, trimmed and up to 500 characters. A missing or blank comment is returned as `null`.
- [ ] Every Material in a response has `stock`. A Material without Movements has a `stock` of 0 and stays in the list.
- [ ] `GET /materials/:id/movements` returns the Movements of only that Material, newest first and by id when the times are equal, in the same shape as the response to a new Movement.
- [ ] A Material without Movements has an empty history. An unknown Material returns `404` from both new endpoints.
- [ ] Movements of a Deactivated Employee stay in the history with their author, and the history shows an Employee's current full name.
- [ ] No endpoint changes or deletes a Movement.
- [ ] A Storekeeper and an Administrator can use both endpoints. Both return `401` without a Session.
- [ ] A generated migration adds the movements table, with references to materials and employees, an index by Material, and check constraints on the type (`receipt` or `withdrawal`) and a positive quantity.
- [ ] Tests cover this through HTTP, and the existing table of protected endpoints includes the new ones.
- [ ] The README describes both endpoints, Stock, and how to record what is already in the warehouse as a Receipt.
