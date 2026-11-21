#!/bin/bash
set -e

# Runs during first-time initialization of the primary PostgreSQL data directory.
REPLICATION_USER="${REPLICATION_USER:-replicator}"
REPLICATION_PASSWORD="${REPLICATION_PASSWORD:-replica-change-me}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set=replication_user="$REPLICATION_USER" \
  --set=replication_password="$REPLICATION_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE %I WITH REPLICATION LOGIN ENCRYPTED PASSWORD %L', :'replication_user', :'replication_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'replication_user')\gexec
SQL

replication_rule="host replication ${REPLICATION_USER} all scram-sha-256"
if ! grep -Fxq "$replication_rule" "$PGDATA/pg_hba.conf"; then
  printf '%s\n' "$replication_rule" >> "$PGDATA/pg_hba.conf"
fi
