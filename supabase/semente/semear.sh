#!/usr/bin/env bash
# Grava (ou atualiza) um arquivo de semente no banco com public.semear_questoes().
# Uso:
#   local:  PGHOST=... supabase/semente/semear.sh supabase/semente/<arquivo>.json psql
#   nuvem:  supabase/semente/semear.sh supabase/semente/<arquivo>.json api
#           (Management API do Supabase; a autenticação vem do ambiente)
set -euo pipefail
ARQUIVO=$1
MODO=${2:-api}
PROJETO=lfczclhgkntraakcsifn
SQL=$(python3 - "$ARQUIVO" <<'PY'
import json, sys
dados = json.load(open(sys.argv[1]))
lote = json.dumps(dados['questoes'], ensure_ascii=False)
assert '$semente$' not in lote
print(f"select public.semear_questoes($semente${lote}$semente$::jsonb) as gravadas;")
PY
)
if [ "$MODO" = psql ]; then
  psql -v ON_ERROR_STOP=1 -tA -d "${PGDATABASE:-estudaai_teste}" -c "$SQL"
else
  curl -sS -X POST "https://api.supabase.com/v1/projects/$PROJETO/database/query" \
    -H 'Content-Type: application/json' \
    -d "$(python3 -c 'import json,sys; print(json.dumps({"query": sys.argv[1]}))' "$SQL")"
  echo
fi
