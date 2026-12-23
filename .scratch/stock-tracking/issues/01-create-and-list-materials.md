# 01: Create and list Materials

Status: ready-for-agent

**Spec:** `.scratch/stock-tracking/spec.md`, user stories 1–8, 14, 15, 33 and 39–41.

**What to build:** An Employee creates a Material with an SKU, a name and a Unit, and sees all Materials in one list ordered by SKU. The field rules, response shape and errors are in the spec. The `stock` field is not part of this ticket: ticket 02 adds it together with Movements.

**Blocked by:** None (can start immediately)

- [ ] `POST /materials` creates a Material and returns `201` with `id`, `sku`, `name`, `unit` and `createdAt`.
- [ ] The SKU is returned in upper case, whatever letter case was sent.
- [ ] An SKU that is taken in any letter case returns `409`.
- [ ] Two Materials can have the same name, and a name can be in any language.
- [ ] Data that breaks a field rule, a missing or unknown field and malformed JSON return `400`.
- [ ] `GET /materials` returns all Materials ordered by SKU, and an empty array when there are none.
- [ ] A Storekeeper and an Administrator can use both endpoints. Both return `401` without a Session.
- [ ] A generated migration adds the materials table, with a unique SKU and a check constraint on the Unit.
- [ ] Tests cover this through HTTP, and the existing table of protected endpoints includes the new ones.
- [ ] The README describes both endpoints, the field rules and the errors, and no longer says that the API does not track materials.
