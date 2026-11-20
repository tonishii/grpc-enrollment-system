#!/bin/bash
set -euo pipefail

: "${PRIMARY_HOST:=db}"
: "${PRIMARY_PORT:=5432}"
: "${POSTGRES_USER:=postgres}"
: "${REPLICATION_USER:=replicator}"
: "${REPLICATION_PASSWORD:?REPLICATION_PASSWORD must be set}"
: "${PGDATA:=/var/lib/postgresql/data}"

mkdir -p "$PGDATA"
chown -R postgres:postgres "$PGDATA"
if [ ! -s "$PGDATA/PG_VERSION" ]; then
  echo "Waiting for primary PostgreSQL at ${PRIMARY_HOST}:${PRIMARY_PORT}..."
  until pg_isready -h "$PRIMARY_HOST" -p "$PRIMARY_PORT" -U "$POSTGRES_USER"; do
    sleep 2
  done

  export PGPASSWORD="$REPLICATION_PASSWORD"
  gosu postgres pg_basebackup \
    --host="$PRIMARY_HOST" --port="$PRIMARY_PORT" \
    --username="$REPLICATION_USER" --pgdata="$PGDATA" \
    --wal-method=stream --write-recovery-conf \
    --create-slot --slot=enrollment_standby --progress
  unset PGPASSWORD
fi

exec /usr/local/bin/docker-entrypoint.sh postgres \
  -c hot_standby=on \
  -c primary_conninfo="host=${PRIMARY_HOST} port=${PRIMARY_PORT} user=${REPLICATION_USER} password=${REPLICATION_PASSWORD} application_name=enrollment_standby" \
  -c primary_slot_name=enrollment_standby
