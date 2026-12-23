# 03: Record Withdrawals

Status: ready-for-agent

**Spec:** `.scratch/stock-tracking/spec.md`, user stories 17–23 and 28. **ADR:** `docs/adr/0002-immutable-movements.md`.

**What to build:** An Employee records a Withdrawal of a Material for any reason, up to the current Stock. A larger Withdrawal is refused with the current Stock in the message, so Stock is never below zero. An Employee can now also correct a mistaken Movement by recording the opposite one.

**Blocked by:** 02 (Record Receipts and see Stock and history)

- [ ] `POST /materials/:id/withdrawals` records a Withdrawal and returns `201` with the same shape as a Receipt and the type `withdrawal`.
- [ ] The rules for the quantity, comment, author and time are the same as for a Receipt.
- [ ] A Withdrawal lowers the Stock and appears in the history.
- [ ] A Withdrawal of exactly the Stock succeeds and leaves a Stock of 0.
- [ ] A Withdrawal larger than the Stock returns `409` with the Stock and the Unit, for example `Only 7 pcs in stock`. The Stock and the history do not change.
- [ ] The Stock of other Materials does not affect the check.
- [ ] An unknown Material returns `404`.
- [ ] The check and the save run in one transaction that takes the write lock before the check. HTTP tests cannot prove this, so it is checked in code review.
- [ ] A Storekeeper and an Administrator can use the endpoint. It returns `401` without a Session.
- [ ] Tests cover this through HTTP, and the existing table of protected endpoints includes the new one.
- [ ] The README describes the endpoint, the refusal, and how to correct a mistaken Movement.
