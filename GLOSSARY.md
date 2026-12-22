# Inventory

Tracks the movement of materials in a warehouse.

## Language

**Employee**:
A person who works with the warehouse and can log in to the system.
_Avoid_: User, account, warehouse worker

**Deactivated Employee**:
An Employee who can no longer log in, for example after leaving the job, but stays on record. An Administrator can activate them again.
_Avoid_: Deleted employee, blocked employee

**Role**:
What an Employee is allowed to do. Each Employee has exactly one Role: Administrator or Storekeeper.
_Avoid_: Permission, group

**Administrator**:
An Employee who manages other Employees and can also do everything a Storekeeper can.
_Avoid_: Admin user, superuser, manager

**Storekeeper**:
An Employee who works with the materials in the warehouse and does not manage other Employees.
_Avoid_: Warehouse worker, warehouse keeper, clerk

**Session**:
A period of up to seven days during which an Employee stays logged in after one login. An Employee can have several Sessions at the same time.
_Avoid_: Token, login
