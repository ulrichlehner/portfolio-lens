#!/bin/sh
# Session start (AGENTS.md rule 12): tidy git, then tell the agent about pending playbook migrations.
# Claude Code runs it as a SessionStart hook; its output reaches the agent. Other harnesses run it by rule.
# Prints nothing when there is nothing to do.
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || true
sh .agents/skills/git-hygiene/tidy.sh --quiet 2>/dev/null || true

pending="$(sh .agents/skills/migrate/migrate.sh 2>/dev/null || true)"
[ -n "$pending" ] || exit 0
n="$(printf '%s\n' "$pending" | grep -c .)"
echo "Playbook: $n migration(s) pending after an update:"
for f in $pending; do
  printf -- '- %s %s\n' "$(sed -n '2,6s/^id: //p' "$f" | head -n 1)" "$(sed -n '2,6s/^title: //p' "$f" | head -n 1)"
done
echo "In your first answer, before other work, offer to apply them (migrate skill) with clickable options:"
echo "\"Apply now (recommended)\" and \"Later\". One line on what they change. Apply them in their own branch and PR."
