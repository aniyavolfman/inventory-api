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

**Material**:
A kind of thing kept in the warehouse, identified by its SKU and counted in one Unit.
_Avoid_: Product, item, goods

**SKU**:
The code that Employees use to identify a Material. No two Materials share one, and letter case makes no difference.
_Avoid_: Article, article number, part number, code

**Unit**:
The measure in which the quantity of a Material is counted, chosen from a fixed list. Quantities are always whole numbers.
_Avoid_: Unit of measure, UOM, measurement

**Movement**:
A permanent record of one quantity of one Material entering or leaving the warehouse, and of the Employee who recorded it. Each Movement is either a Receipt or a Withdrawal.
_Avoid_: Transaction, operation, stock change

**Receipt**:
A Movement that brings a quantity of a Material into the warehouse.
_Avoid_: Delivery, arrival, income

**Withdrawal**:
A Movement that takes a quantity of a Material out of the warehouse for any reason, including use, damage and loss.
_Avoid_: Write-off, issue, expense

**Stock**:
The quantity of a Material in the warehouse now: all its Receipts minus all its Withdrawals. It is never below zero.
_Avoid_: Balance, remainder, inventory level
