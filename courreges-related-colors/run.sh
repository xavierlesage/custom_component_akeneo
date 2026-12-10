#!/bin/sh
# Lanceur pour cron : verrou anti-chevauchement, journal horodaté avec rotation,
# et sortie console UNIQUEMENT en cas d'échec (cron n'envoie donc un e-mail qu'en cas de problème).
#
#   ./run.sh            → simulation
#   ./run.sh --apply    → écriture
set -u
cd "$(dirname "$0")" || exit 1

LOG_DIR=logs
LOG="$LOG_DIR/related-colors.log"
MAX_LOG_BYTES=5242880            # 5 Mo, puis rotation vers related-colors.log.1
NODE="${NODE:-node}"             # chemin de Node si besoin : NODE=/usr/local/bin/node ./run.sh

mkdir -p "$LOG_DIR"
if [ -f "$LOG" ] && [ "$(wc -c < "$LOG")" -gt "$MAX_LOG_BYTES" ]; then
  mv -f "$LOG" "$LOG.1"
fi

# Une seule exécution à la fois (si flock est disponible).
if command -v flock >/dev/null 2>&1; then
  exec 9>"$LOG_DIR/.lock"
  if ! flock -n 9; then
    echo "$(date '+%Y-%m-%d %H:%M:%S') exécution précédente encore en cours, passage ignoré" >> "$LOG"
    exit 0
  fi
fi

OUT=$(mktemp)
"$NODE" related-colors.mjs "$@" > "$OUT" 2>&1
CODE=$?
{ cat "$OUT"; echo "----- fin, code de sortie $CODE"; echo; } >> "$LOG"

if [ "$CODE" -ne 0 ]; then
  echo "related_colors : échec (code $CODE) sur $(hostname) le $(date '+%Y-%m-%d %H:%M:%S')"
  echo "Dernières lignes du journal ($(pwd)/$LOG) :"
  tail -n 40 "$OUT"
fi
rm -f "$OUT"
exit "$CODE"
