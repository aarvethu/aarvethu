 -- init.sql — runs on first DB creation only.
 -- Creates schemas and the CITEXT extension.
 -- Migrations (server/migrations/*.sql) are applied separately by the server or a migrate tool.
 CREATE EXTENSION IF NOT EXISTS citext;
 CREATE EXTENSION IF NOT EXISTS pgcrypto;

(End of file - total 5 lines)