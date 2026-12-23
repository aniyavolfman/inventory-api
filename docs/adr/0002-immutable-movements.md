# Immutable Movements and computed Stock

A Movement is never changed or deleted. An Employee corrects a mistake by recording the opposite Movement, with the reason in its comment. We chose this over editable Movements so that the history always explains the Stock and shows who recorded what. The cost is that a mistake and its correction both stay in the history, with no formal link between them.

Stock is not stored: it is the sum of a Material's Receipts minus the sum of its Withdrawals. We chose this over a stored quantity, which is faster to read but could drift from the history. A Withdrawal must check the Stock and save the Movement in one transaction that takes the write lock first, so that simultaneous Withdrawals cannot take the Stock below zero.
