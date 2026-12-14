#!/bin/bash
# Release night, before stage 3 drops monthly_sales: a spreadsheet hard copy (CSV) of every sale
# up to the end of November 2026, from a production data dump. Needs the local stack running.
#   scripts/release/export-monthly-sales.sh exports/<date>-release
# The folder must hold schema.sql and data.sql from:
#   supabase db dump --linked -f <dir>/schema.sql && supabase db dump --linked --data-only -f <dir>/data.sql
set -euo pipefail
DIR=${1:?usage: export-monthly-sales.sh <dump folder>}
C=supabase_db_shal-phyoke-admin
OUT="$DIR/monthly_sales_to_2026-11-30.csv"

docker exec $C psql -U postgres -qc "drop database if exists ms_export" -c "create database ms_export"
{
  echo "create schema if not exists extensions; create extension if not exists \"uuid-ossp\" with schema extensions;"
  # The table definition (its category column as plain text; no foreign keys: nothing else is loaded here).
  awk '/^CREATE TABLE IF NOT EXISTS "public"."monthly_sales"/,/\);/' "$DIR/schema.sql" | sed -E 's/"public"\."[a-z_]+"(,|$)/text\1/' 
  # Its rows: a COPY block (dump with --use-copy, as the runbook does) or INSERT statements over several lines.
  awk '/^COPY "public"."monthly_sales" /{f=1} f{print} f&&/^\\\.$/{f=0}' "$DIR/data.sql"
  awk '/^INSERT INTO "public"."monthly_sales"/{f=1} f{print} f&&/\);$/{f=0}' "$DIR/data.sql"
} | docker exec -i $C psql -U postgres -d ms_export -q -v ON_ERROR_STOP=1

docker exec $C psql -U postgres -d ms_export -c "\copy (select * from public.monthly_sales where sale_date < '2026-12-01' order by sale_timestamp) to stdout with csv header" > "$OUT"
docker exec $C psql -U postgres -d ms_export -Atc "select 'rows to 30 Nov: ' || count(*) || ', revenue: ' || sum(total_revenue) from public.monthly_sales where sale_date < '2026-12-01'"
docker exec $C psql -U postgres -qc "drop database ms_export"
[ "$(wc -l < "$OUT")" -gt 1 ] || { echo "No rows written: the dump has no monthly_sales data" >&2; exit 1; }
echo "Wrote $OUT"
