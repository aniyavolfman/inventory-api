# 04: Create and list Employees

Status: ready-for-agent
Blocked by: 01
Spec: [Employee authentication](../spec.md)

## What to build

An Administrator creates Employees with either Role and sees the list of all Employees. A new Storekeeper can log in and use the API, but cannot manage Employees.

## Acceptance criteria

- [ ] `POST /employees` creates an Employee from a username, full name, Role and password, and returns `201` with the Employee.
- [ ] The new Employee can log in with that password.
- [ ] A username that is already taken, in any letter case, returns `409`.
- [ ] Missing, invalid or unknown fields return `400`. The rules for username, full name and password are the same as in `admin:create`.
- [ ] `GET /employees` returns all Employees.
- [ ] No response contains the password hash.
- [ ] A Storekeeper gets `403` on both endpoints and can still use `GET /me`.
- [ ] Both endpoints return `401` without a Session.
- [ ] The Administrator-only restriction is an explicit, reusable guard on the endpoint. Endpoints without it stay open to both Roles.
- [ ] The README lists both endpoints and describes the two Roles.
