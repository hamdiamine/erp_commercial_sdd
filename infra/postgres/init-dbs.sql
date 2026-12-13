-- Database-per-Service initialization for PostgreSQL 16
-- Creates 3 strictly isolated databases and dedicated roles:
--   - auth_db       (apps/auth-service)
--   - commercial_db (apps/commercial-service)
--   - audit_db      (apps/audit-service)

CREATE ROLE auth_user WITH LOGIN PASSWORD 'auth_dev_password';
CREATE DATABASE auth_db OWNER auth_user;
REVOKE ALL ON DATABASE auth_db FROM PUBLIC;
GRANT ALL PRIVILEGES ON DATABASE auth_db TO auth_user;

CREATE ROLE commercial_user WITH LOGIN PASSWORD 'commercial_dev_password';
CREATE DATABASE commercial_db OWNER commercial_user;
REVOKE ALL ON DATABASE commercial_db FROM PUBLIC;
GRANT ALL PRIVILEGES ON DATABASE commercial_db TO commercial_user;

CREATE ROLE audit_user WITH LOGIN PASSWORD 'audit_dev_password';
CREATE DATABASE audit_db OWNER audit_user;
REVOKE ALL ON DATABASE audit_db FROM PUBLIC;
GRANT ALL PRIVILEGES ON DATABASE audit_db TO audit_user;
