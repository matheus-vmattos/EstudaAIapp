#!/usr/bin/env bash
# Aplica todas as migrações num banco novo e roda os testes SQL.
# Uso: PGHOST=... PGPORT=... PGUSER=postgres supabase/testes/rodar.sh
set -euo pipefail
cd "$(dirname "$0")/.."
BANCO=estudaai_teste
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $BANCO" -c "create database $BANCO"
P="psql -v ON_ERROR_STOP=1 -q -d $BANCO"
$P -f testes/supabase_minimo.sql
for f in migrations/*.sql; do
  echo "migração: $f"
  $P -f "$f"
done
for t in testes/*.sql; do
  [ "$(basename "$t")" = supabase_minimo.sql ] && continue
  echo -n "teste: $t ... "
  $P -o /dev/null -f "$t"
  echo ok
done
