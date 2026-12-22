# 05: Change and deactivate Employees

Status: ready-for-agent
Blocked by: 04
Spec: [Employee authentication](../spec.md)

## What to build

An Administrator corrects an Employee's full name, changes their Role, and deactivates or activates them. Deactivation cuts access at once on every device but keeps the Employee on record. The API never lets the last active Administrator disappear.

## Acceptance criteria

- [ ] `PATCH /employees/:id` changes any combination of `fullName`, `role` and `active`, and returns `200` with the Employee.
- [ ] An empty body, invalid values or unknown fields, including `username`, return `400` and change nothing.
- [ ] An unknown Employee returns `404`.
- [ ] A Role change applies from the Employee's next request, without a new login.
- [ ] Deactivation deletes all Sessions of the Employee, so their next request gets `401`.
- [ ] Login as a Deactivated Employee returns the same `401` response as a wrong password.
- [ ] An Employee deactivated while their password is being verified does not get a Session.
- [ ] A Deactivated Employee stays in `GET /employees`, and their username stays taken.
- [ ] After activation, the Employee can log in with the existing password. Old Sessions do not come back.
- [ ] Deactivating the last active Administrator or changing their Role returns `409` and changes nothing, also when they change themselves. Deactivated Administrators do not count as active.
- [ ] The last Administrator check and the change happen in one transaction.
- [ ] A Storekeeper gets `403`, and a request without a Session gets `401`.
- [ ] The README lists the endpoint and describes deactivation.
