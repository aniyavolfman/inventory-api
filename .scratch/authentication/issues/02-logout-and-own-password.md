# 02: Log out and change own password

Status: ready-for-agent
Blocked by: 01
Spec: [Employee authentication](../spec.md)

## What to build

An Employee ends the current Session by logging out, and changes their own password by confirming the current one. A password change logs them out everywhere except the device they are using.

## Acceptance criteria

- [ ] `POST /logout` returns `204`, deletes the current Session and clears the cookie. The old token then gets `401`.
- [ ] Logout does not end the Employee's other Sessions.
- [ ] `PUT /me/password` with the correct current password returns `204`. The new password then works for login and the old one does not.
- [ ] After the change, the current Session still works and the Employee's other Sessions get `401`. Sessions of other Employees are not affected.
- [ ] The new password hash and the Session deletion are saved in one transaction.
- [ ] A wrong current password returns `403` and changes nothing.
- [ ] A new password that breaks the password rules returns `400` and changes nothing.
- [ ] Both endpoints return `401` without a Session.
- [ ] The README lists both endpoints.
