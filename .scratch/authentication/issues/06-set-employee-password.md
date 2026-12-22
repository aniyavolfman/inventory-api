# 06: Set a new password for an Employee

Status: ready-for-agent
Blocked by: 04
Spec: [Employee authentication](../spec.md)

## What to build

An Administrator sets a new password for an Employee who forgot theirs or whose password leaked. All Sessions of that Employee end.

## Acceptance criteria

- [ ] `PUT /employees/:id/password` sets the new password and returns `204`.
- [ ] The Employee can log in with the new password and not with the old one.
- [ ] All Sessions of that Employee get `401`. Sessions of other Employees are not affected.
- [ ] Administrators who target themselves also lose their current Session.
- [ ] The new password hash and the Session deletion are saved in one transaction.
- [ ] A password that breaks the password rules returns `400` and changes nothing.
- [ ] An unknown Employee returns `404`.
- [ ] A Storekeeper gets `403`, and a request without a Session gets `401`.
- [ ] The README lists the endpoint and explains what to do when an Employee, or the only Administrator, forgets the password.
