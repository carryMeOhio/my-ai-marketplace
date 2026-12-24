#!/usr/bin/env bash
# Self-test for the architecture-review read-only guard. Run from anywhere:
#   bash plugins/architecture-review/hooks/guards.test.sh
# Each case: t <args> <expected exit 0|2> <tool> <arg> [agent_type]
set -u

here="$(cd "$(dirname "$0")" && pwd)"
pass=0; fail=0
command -v jq >/dev/null 2>&1 || { echo "guards.test.sh needs jq"; exit 1; }
PROJ="$(mktemp -d)"; export CLAUDE_PROJECT_DIR="$PROJ"; trap 'rm -rf "$PROJ"' EXIT

t() {
  local args="$1" expected="$2" tool="$3" arg="$4" atype="${5:-}" json actual
  if [ "$tool" = "Bash" ]; then
    json="$(jq -nc --arg t "$tool" --arg c "$arg" '{tool_name:$t, tool_input:{command:$c}}')"
  else
    json="$(jq -nc --arg t "$tool" --arg p "$arg" '{tool_name:$t, tool_input:{file_path:$p}}')"
  fi
  [ -n "$atype" ] && json="$(printf '%s' "$json" | jq -c --arg a "$atype" '. + {agent_type:$a}')"
  # shellcheck disable=SC2086
  printf '%s' "$json" | "$here/readonly-guard.sh" $args >/dev/null 2>&1; actual=$?
  if [ "$actual" = "$expected" ]; then
    pass=$((pass+1)); printf 'PASS  %-50s %-6s %s\n' "$args${atype:+ [$atype]}" "$tool" "$arg"
  else
    fail=$((fail+1)); printf 'FAIL  %-50s %-6s %s  (expected %s, got %s)\n' "$args${atype:+ [$atype]}" "$tool" "$arg" "$expected" "$actual"
  fi
}

AR=architecture-review:architecture-reviewer
F="inspect $AR"

# agent filter: the hook runs for every tool call, so it must ignore everyone else
t "$F" 2 Bash  'rm -rf build'      "$AR"
t "$F" 2 Bash  'rm -rf build'      'architecture-reviewer'
t "$F" 0 Bash  'rm -rf build'      ''
t "$F" 0 Bash  'rm -rf build'      'sdd-engineering:implementer'
t "$F" 2 Write 'src/a.ts'          "$AR"
t "$F" 0 Write 'src/a.ts'          ''

# inspect allowlist
t inspect 0 Bash  'git diff $(git merge-base HEAD origin/main) --name-only'
t inspect 0 Bash  'BASE=$(git merge-base HEAD origin/main) && git diff --name-only "$BASE"'
t inspect 0 Bash  'git ls-files --others --exclude-standard'
t inspect 0 Bash  'git grep -n "from .*repository" -- "src/modules/*/routes.ts" | head -20'
t inspect 0 Bash  'git status --porcelain 2>/dev/null | wc -l'
t inspect 0 Bash  'git branch --show-current'
t inspect 0 Bash  'find src -name "*.ts" | sort | uniq'
t inspect 0 Bash  'cd packages/api && cat package.json | jq .dependencies'
t inspect 0 Read  'src/app.ts'
t inspect 2 Bash  'git checkout main'
t inspect 2 Bash  'git diff --output=a'
t inspect 2 Bash  'BASE=x git diff'
t inspect 2 Bash  'X=$(rm -rf y)'
t inspect 2 Bash  'cat a > b'
t inspect 2 Bash  'cat a & rm b'
t inspect 2 Bash  'echo `rm x`'
t inspect 2 Bash  'find . -name x -delete'
t inspect 2 Bash  'find . -exec rm {} ;'
t inspect 2 Bash  'sort -o out.txt in.txt'
t inspect 2 Bash  'pnpm test'
t inspect 2 Bash  'npx depcruise src'
t inspect 2 Bash  'curl https://example.com'
t inspect 2 Bash  'GIT_EXTERNAL_DIFF=x git diff'
t inspect 2 Edit  'docs/x.md'
t inspect 2 NotebookEdit 'x.ipynb'

echo "---"
echo "passed: $pass  failed: $fail"
[ "$fail" -eq 0 ]
