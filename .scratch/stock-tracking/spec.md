# Stock tracking

Status: ready-for-agent

## Problem Statement

The API knows who works with the warehouse, but not what is in it. Employees cannot record which Materials the warehouse keeps, what came in, what went out or how much is left. When a quantity looks wrong, nobody can see what happened or who recorded it.

## Solution

Employees keep a list of Materials, each with an SKU, a name and a Unit. They record every Receipt and Withdrawal of a Material. The API shows the current Stock of all Materials and the full history of Movements of one Material, with the Employee who recorded each one. A Withdrawal larger than the Stock is refused, so Stock is never below zero.

## User Stories

"Employee" means either Role, because Storekeepers and Administrators have the same access to everything in this feature.

### Materials

1. As an Employee, I want to create a Material with an SKU, a name and a Unit, so that I can track it in the warehouse.
2. As an Employee, I want each SKU to belong to only one Material, so that an SKU never points at two different things.
3. As an Employee, I want letter case in an SKU not to matter, so that `ab-1` and `AB-1` cannot become two Materials.
4. As an Employee, I want SKUs always shown in upper case, so that they look the same everywhere.
5. As an Employee, I want to choose the Unit from a fixed list, so that the same Unit is not spelled in several ways.
6. As an Employee, I want small Units such as grams, millilitres and centimetres, so that I can record amounts that are not whole kilograms, litres or metres.
7. As an Employee, I want to write a name in any language, so that I can use the names that the warehouse uses.
8. As an Employee, I want two Materials to be able to have the same name, so that similar Materials differ by SKU only.
9. As an Employee, I want to change the name of a Material, so that I can fix a mistake.
10. As an Employee, I want to change the SKU of a Material, so that I can fix a mistake or follow a new numbering.
11. As an Employee, I want a Material to keep its Movements and Stock when its SKU or name changes, so that no history is lost.
12. As an Employee, I want to change the Unit of a Material that has no Movements, so that I can fix a mistake made at creation.
13. As an Employee, I want the API to refuse a Unit change once a Material has Movements, so that 100 kg in the history cannot turn into 100 m.
14. As an Employee, I want a clear error when an SKU is taken, so that I know to look for the existing Material.
15. As an Employee, I want a clear error when the data of a Material is invalid, so that I know what to correct.

### Receipts and Withdrawals

16. As an Employee, I want to record a Receipt of a Material, so that its Stock grows by that quantity.
17. As an Employee, I want to record a Withdrawal of a Material, so that its Stock falls by that quantity.
18. As an Employee, I want to record a Withdrawal for any reason, including use, damage and loss, so that the Stock matches what is really there.
19. As an Employee, I want to withdraw exactly all of the Stock, so that it reaches zero.
20. As an Employee, I want the API to refuse a Withdrawal larger than the Stock, so that the Stock is never below zero.
21. As an Employee, I want a refused Withdrawal to tell me the current Stock, so that I know how much I can withdraw.
22. As an Employee, I want a refused Withdrawal to leave no trace in the history, so that the history has only what really happened.
23. As an Employee, I want two simultaneous Withdrawals never to take more than the Stock together, so that the rule also holds when colleagues work at the same time.
24. As an Employee, I want to add a comment to a Movement, so that others can see the reason for it.
25. As an Employee, I want to leave the comment out, so that routine Movements are quick to record.
26. As an Employee, I want the API to record me as the author of my Movement, so that I do not enter it and nobody can enter someone else.
27. As an Employee, I want the API to set the time of a Movement, so that the history shows when it was really recorded.
28. As an Employee, I want to correct a mistaken Movement by recording the opposite one with a comment, so that the Stock is right again and the history explains why.
29. As an Employee, I want to record what is already in the warehouse as a Receipt, so that I can start using the system with existing Materials.
30. As an Employee, I want a clear error when a quantity is not a whole number in the allowed range, so that a typing mistake does not spoil the Stock.

### Stock and history

31. As an Employee, I want to see all Materials with their current Stock in one list, so that I know what the warehouse has.
32. As an Employee, I want Materials with zero Stock in the list, so that I can see what has run out.
33. As an Employee, I want the list ordered by SKU, so that I can find a Material easily.
34. As an Employee, I want to see all Movements of one Material, newest first, so that I can see how its Stock came to be.
35. As an Employee, I want each Movement to show its type, quantity, comment, time and author, so that I know what happened and whom to ask.
36. As an Employee, I want Movements recorded by a Deactivated Employee to stay in the history with their author, so that the history is complete after someone leaves.
37. As an Employee, I want an empty history for a Material without Movements, so that I can tell it apart from a Material that does not exist.
38. As an Employee, I want Movements to be impossible to change or delete, so that I can trust the history.

### Access

39. As a Storekeeper, I want to do everything in this feature, so that I can work without an Administrator.
40. As an Administrator, I want to do everything that a Storekeeper can, so that I can step in when needed.
41. As an Administrator, I want every endpoint of this feature to require a Session, so that only Employees can see or change the Stock.

## Implementation Decisions

### Architecture

- The feature is a new materials module next to the employees module, with the same split: thin routes that parse the request and map errors to statuses, and functions that hold the rules and take the database. Its routes are registered behind the authentication middleware and do not use the Administrator check.
- Movements are immutable and Stock is computed, as described in ADR 0002. No endpoint changes or deletes a Movement.
- No new dependencies.

### Schema

- A new materials table: id, SKU (unique, stored in upper case), name, Unit and creation time.
- A new movements table: id, Material, Employee, type (`receipt` or `withdrawal`), quantity (always positive), comment (nullable) and creation time. It references materials and employees, and is indexed by Material.
- Check constraints cover the Unit list, the Movement type and a positive quantity, like the existing constraint on Role.
- Each table gets its own generated migration, in the ticket that first needs it. Existing tables do not change.
- Stock is not a column.

### Field rules

| Field | Rule |
| --- | --- |
| `sku` | 1 to 32 characters: Latin letters, digits, `.`, `_`, `-` and `/`. Stored and returned in upper case. Not trimmed, so spaces are an error. |
| `name` | 1 to 100 characters after trimming, in any language. Does not have to be unique. |
| `unit` | One of `pcs`, `kg`, `g`, `l`, `ml`, `m`, `cm`, in exactly this letter case. The API never converts between Units. |
| `quantity` | A JSON whole number from 1 to 1,000,000. A string is an error. |
| `comment` | Optional string of up to 500 characters after trimming. A missing or blank comment is stored and returned as `null`. |

Characters are counted as Unicode code points, as for Employees.

### API contract

| Endpoint | Body | Success |
| --- | --- | --- |
| `GET /materials` | none | `200`, array of Materials ordered by SKU |
| `POST /materials` | `sku`, `name`, `unit` | `201`, Material |
| `PATCH /materials/:id` | at least one of `sku`, `name`, `unit` | `200`, Material |
| `POST /materials/:id/receipts` | `quantity`, optional `comment` | `201`, Movement |
| `POST /materials/:id/withdrawals` | `quantity`, optional `comment` | `201`, Movement |
| `GET /materials/:id/movements` | none | `200`, array of Movements, newest first |

- A Material in a response has `id`, `sku`, `name`, `unit`, `stock` and `createdAt`. A new Material has a `stock` of 0.
- A Movement in a response has `id`, `type`, `quantity`, `comment`, `createdAt` and `employee`. The `employee` has only `id`, `username` and `fullName`, with the current full name of the Employee. The response to a new Movement has the same shape as an entry in the history.
- Movements with the same time are ordered by id, so the order is stable.
- Neither list has pages or filters.

### Errors

Errors have the existing form `{"error": "<message>"}`.

- `400`: invalid data, a missing field, an unknown field or malformed JSON.
- `401`: no valid Session.
- `404`: the Material does not exist, or the id in the path cannot be an id.
- `409`: the SKU is taken, the Withdrawal is larger than the Stock, or the Unit of a Material with Movements would change.

A refused Withdrawal returns the Stock and the Unit in its message, for example `Only 7 pcs in stock`.

### Behavior

- A Withdrawal checks the Stock and saves the Movement in one transaction that takes the write lock before the check, like the existing protection of the last Administrator.
- A Unit change checks for Movements and saves the change in the same kind of transaction.
- A `PATCH` applies all of its changes or none. Sending the current Unit of a Material with Movements is not a change and is allowed. The same is true for a Material's own SKU.
- The author of a Movement is the Employee of the current Session, and the time comes from the server. A body that contains either is refused as having an unknown field.

### Documentation

- The README describes the new endpoints, field rules and errors, how to correct a mistake and how to record what is already in the warehouse. The sentence that the API does not track materials yet is removed.

## Testing Decisions

- A good test sends HTTP requests and checks the status and body. It does not read tables or call internal functions, so it survives a change of the internals.
- There is one seam, and it already exists: the whole app created over an in-memory database and called through HTTP. No new seam is needed.
- Tests cover Materials, Movements, Stock and history through the endpoints. They check effects through other endpoints: for example, a refused Withdrawal leaves both the Stock and the history unchanged.
- Boundaries to cover: withdrawing exactly the Stock and one more, the smallest and largest quantity, a fraction, a numeric string, the length limits, and an SKU taken in another letter case, both at creation and on change.
- Access tests: a Storekeeper can use every endpoint, and the existing table of protected endpoints gains the new ones.
- Prior art: the API tests of Employees, the tests of changing an Employee and the protection tests, with the existing helpers that create an Administrator and log in.
- The transaction cannot be fully proven at this seam. Within one server process the check and the save run without interruption, so parallel requests pass even without the write lock. The lock matters when another process uses the same database file, and it is checked in code review.

## Out of Scope

- Several warehouses, storage locations and transfers between them.
- Movements with several Materials, such as delivery notes.
- Fractional quantities and conversion between Units.
- Changing or deleting Movements, and a formal link between a mistake and its correction.
- Movements with a date in the past.
- Deleting or deactivating Materials.
- An endpoint for a single Material.
- Pages, filters and search in the lists.
- Protection against a request that is sent twice. It records two Movements, and an Employee corrects the extra one.
- Prices, suppliers, customers, minimum Stock and notifications.
- The full name that an author had when the Movement was recorded.

## Further Notes

- The terms are defined in `GLOSSARY.md`. The reasons for immutable Movements and computed Stock are in `docs/adr/0002-immutable-movements.md`.
