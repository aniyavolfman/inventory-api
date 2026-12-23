# 04: Change a Material

Status: ready-for-agent

**Spec:** `.scratch/stock-tracking/spec.md`, user stories 9–13.

**What to build:** An Employee changes the SKU, name or Unit of a Material. Its Movements and Stock stay with it. The Unit can change only while the Material has no Movements, so that recorded quantities keep their meaning.

**Blocked by:** 02 (Record Receipts and see Stock and history)

- [ ] `PATCH /materials/:id` changes any of `sku`, `name` and `unit`, and returns `200` with the Material, including its `stock`.
- [ ] The field rules are the same as at creation. Invalid data, an empty body, an unknown field and malformed JSON return `400`.
- [ ] An SKU taken by another Material in any letter case returns `409`. Sending the Material's own SKU succeeds.
- [ ] Changing the Unit succeeds without Movements and returns `409` with Movements. Sending the current Unit always succeeds.
- [ ] A refused request changes nothing, also when its other fields are valid.
- [ ] The Stock and the history do not change when the SKU or name changes.
- [ ] An unknown Material returns `404`.
- [ ] The check for Movements and the save run in one transaction that takes the write lock before the check. HTTP tests cannot prove this, so it is checked in code review.
- [ ] A Storekeeper and an Administrator can use the endpoint. It returns `401` without a Session.
- [ ] Tests cover this through HTTP, and the existing table of protected endpoints includes the new one.
- [ ] The README describes the endpoint and its errors.
