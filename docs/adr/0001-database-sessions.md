# Database sessions instead of JWT

Employees authenticate with a session stored in the database: login creates a row, and a cookie carries its token. We chose this over JWT because deleting the row revokes access immediately, for example when an Employee is deactivated. The cost is a database lookup on every authenticated request.

A session lives for a fixed seven days and is never extended. The database stores only a SHA-256 hash of the token, so a copy of the database file does not expose usable sessions.
