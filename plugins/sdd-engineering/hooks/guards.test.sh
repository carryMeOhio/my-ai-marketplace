#!/usr/bin/env bash
# Self-test for the sdd-engineering guard hooks. Runs against a throwaway project dir, so it
# can be run from anywhere:
#   bash plugins/sdd-engineering/hooks/guards.test.sh
# Each case: t <guard> <args|-> <expected exit 0|2> <tool> <arg> [session_id] [agent_type] [agent_id]
#   tool Bash -> arg is the command; tool Edit/Write/... -> arg is the file_path.
#   args is the guard's argument list ("-" for none), e.g. "spec-creator" or "verify sdd-engineering:plan-verifier".
set -u

here="$(cd "$(dirname "$0")" && pwd)"
pass=0; fail=0

command -v jq >/dev/null 2>&1 || { echo "guards.test.sh needs jq"; exit 1; }

# Throwaway project with a config, and an isolated spec lock dir; both removed on exit.
PROJ="$(mktemp -d)"; PROJ="$(cd "$PROJ" && pwd -P)"
SPEC_LOCK_DIR="$(mktemp -d)"
export CLAUDE_PROJECT_DIR="$PROJ" SPEC_LOCK_DIR
trap 'rm -rf "$PROJ" "$SPEC_LOCK_DIR"' EXIT
mkdir -p "$PROJ/.claude"
cat > "$PROJ/.claude/sdd-engineering.json" <<'EOF'
{
  "specRoots": ["docs/specs", "packages/api/specs", "packages/web/specs/"],
  "verify": { "typecheck": "make typecheck", "testRelated": "pnpm --filter api test", "testFull": "" },
  "protectedPaths": ["migrations/meta/*", "src/generated/*"]
}
EOF

t() {
  local guard="$1" args="$2" expected="$3" tool="$4" arg="$5" sid="${6:-}" atype="${7:-}" aid="${8:-}" json actual
  if [ "$tool" = "Bash" ]; then
    json="$(jq -nc --arg t "$tool" --arg c "$arg" '{tool_name:$t, tool_input:{command:$c}}')"
  else
    json="$(jq -nc --arg t "$tool" --arg p "$arg" '{tool_name:$t, tool_input:{file_path:$p}}')"
  fi
  [ -n "$sid" ]   && json="$(printf '%s' "$json" | jq -c --arg s "$sid" '. + {session_id:$s}')"
  [ -n "$atype" ] && json="$(printf '%s' "$json" | jq -c --arg a "$atype" '. + {agent_type:$a}')"
  [ -n "$aid" ]   && json="$(printf '%s' "$json" | jq -c --arg a "$aid" '. + {agent_id:$a}')"
  if [ "$args" = "-" ]; then
    printf '%s' "$json" | "$here/$guard" >/dev/null 2>&1; actual=$?
  else
    # shellcheck disable=SC2086
    printf '%s' "$json" | "$here/$guard" $args >/dev/null 2>&1; actual=$?
  fi
  if [ "$actual" = "$expected" ]; then
    pass=$((pass+1)); printf 'PASS  %-18s %-36s %-9s %s\n' "${guard%.sh}" "$args${atype:+ [$atype]}" "$tool" "$arg"
  else
    fail=$((fail+1)); printf 'FAIL  %-18s %-36s %-9s %s  (expected %s, got %s)\n' "${guard%.sh}" "$args${atype:+ [$atype]}" "$tool" "$arg" "$expected" "$actual"
  fi
}

I=implementer-guard.sh; R=readonly-guard.sh; W=write-scope-guard.sh
IMPL=sdd-engineering:implementer; SPEC=sdd-engineering:spec-creator; VER=sdd-engineering:plan-verifier

# --- agent filter: the hooks run for every tool call, so they must ignore everyone else ---
t $I "$IMPL" 2 Bash  'git commit -m x'              '' "$IMPL"
t $I "$IMPL" 2 Bash  'git commit -m x'              '' 'implementer'          # bare name (project-level copy)
t $I "$IMPL" 0 Bash  'git commit -m x'              '' ''                     # main thread: no agent_type
t $I "$IMPL" 0 Bash  'git commit -m x'              '' 'research-tools:researcher'
t $I "$IMPL" 0 Bash  'git commit -m x'              '' 'other-plugin:implementer-helper'
t $W "spec-creator $SPEC" 0 Write 'src/app.ts'      s0 ''
t $W "spec-creator $SPEC" 2 Write 'src/app.ts'      s0 "$SPEC"
t $R "verify $VER" 0 Bash  'rm -rf build'           '' ''
t $R "verify $VER" 0 Bash  'rm -rf build'           '' "$IMPL"
t $R "verify $VER" 2 Bash  'rm -rf build'           '' "$VER"
PLAN=sdd-engineering:implementation-planner
t $R "inspect $PLAN" 2 Bash  'pnpm test'               '' "$PLAN"   # planner may not even run tests
t $R "inspect $PLAN" 2 Write 'docs/plans/PLAN-01.md'   '' "$PLAN"   # the main thread saves the plan, not the planner
t $R "inspect $PLAN" 0 Bash  'git log --oneline -5'    '' "$PLAN"
t $R "inspect $PLAN" 0 Write 'docs/plans/PLAN-01.md'   '' ''        # main thread saving the plan is fine

# --- implementer: bash ---
t $I - 2 Bash  'git push origin HEAD'
t $I - 2 Bash  'git -C sub reset --hard'
t $I - 2 Bash  'gh pr create'
t $I - 2 Bash  'rm -rf src'
t $I - 2 Bash  'docker compose down -v'
t $I - 2 Bash  'pnpm db:migrate'
t $I - 2 Bash  'npx prisma migrate dev'
t $I - 2 Bash  'pnpm add zod'
t $I - 2 Bash  'npm ci'
t $I - 2 Bash  'yarn add lodash'
t $I - 2 Bash  'pip install requests'
t $I - 2 Bash  'npx -y some-tool'
t $I - 2 Bash  'curl https://example.com'
t $I - 2 Bash  'cat .env'
t $I - 2 Bash  'cat ~/.aws/credentials'
t $I - 0 Bash  'pnpm typecheck'
t $I - 0 Bash  'cd packages/api && pnpm exec vitest related --run src/a.ts 2>&1 | tail -n 40'
t $I - 0 Bash  'yarn test'
t $I - 0 Bash  'git status --porcelain'
t $I - 0 Bash  'git diff --stat'
# --- implementer: writes ---
t $I - 0 Write 'src/modules/reviews/service.ts'
t $I - 0 Edit  "$PROJ/src/app.ts"
t $I - 0 Write '.env.example'
t $I - 2 Write '/tmp/x.ts'
t $I - 2 Write 'src/../../outside.ts'
t $I - 2 Write '.env.local'
t $I - 2 Write 'pnpm-lock.yaml'
t $I - 2 Write 'packages/api/package-lock.json'
t $I - 2 Write '.claude/settings.json'
t $I - 2 Write '.git/config'
t $I - 2 Write 'migrations/meta/_journal.json'                # protectedPaths from config
t $I - 2 Edit  'src/generated/client.ts'                      # protectedPaths from config
t $I - 0 Write 'migrations/0001_init.sql'
t $I - 2 NotebookEdit 'secrets.json'

# --- spec-creator: module lock (session s1 locks to docs/specs on its first write) ---
S=spec-creator
t $W $S 0 Write 'docs/specs/SPEC-01-x.md'                     s1
t $W $S 0 Edit  'docs/specs/SPEC-01-x.md'                     s1
t $W $S 0 Write 'docs/specs/assets/SPEC-01/notes.md'          s1
t $W $S 2 Write 'packages/api/specs/SPEC-02-y.md'             s1
t $W $S 0 Edit  'packages/api/specs/README.md'                s1   # registry of any root is always writable
t $W $S 0 Write 'packages/api/specs/SPEC-02-y.md'             s2
t $W $S 2 Write 'docs/specs/SPEC-01-x.md'                     s2
t $W $S 0 Write 'packages/web/specs/SPEC-03-z.md'             s3   # root given with a trailing slash in config
# same session, different agents (subagent ids) lock independently; main thread uses "main"
t $W $S 0 Write 'docs/specs/SPEC-04-a.md'                     s4 '' agentA
t $W $S 0 Write 'packages/api/specs/SPEC-05-b.md'             s4 '' agentB
t $W $S 2 Write 'packages/api/specs/SPEC-05-b.md'             s4 '' agentA
t $W $S 0 Write 'docs/specs/SPEC-06-c.md'                     s4
t $W $S 2 Write 'packages/api/specs/SPEC-06-c.md'             s4
# --- spec-creator: path and type rules ---
t $W $S 2 Write 'docs/specs/x.ts'                             s5
t $W $S 2 Write 'src/notes.md'                                s5
t $W $S 2 Write 'packages/api/docs/x.md'                      s5
t $W $S 2 Write 'docs/specs/../../src/a.md'                   s5
t $W $S 2 Write '.claude/agents/x.md'                         s5
t $W $S 2 Write 'CLAUDE.md'                                   s5
t $W $S 2 Write '/tmp/docs/specs/x.md'                        s5
t $W $S 2 NotebookEdit 'docs/specs/x.ipynb'                   s5
t $W $S 2 Write 'docs/specs/SPEC-09-nosession.md'
# --- spec-creator: Bash is read-only ---
t $W $S 0 Bash  'git log --oneline -5'
t $W $S 0 Bash  'grep -rn "SPEC-" docs/specs'
t $W $S 2 Bash  'echo x > docs/specs/a.md'
t $W $S 2 Bash  'cp a.md docs/specs/a.md'

# --- readonly inspect ---
t $R inspect 0 Bash  'git diff $(git merge-base HEAD origin/main) --name-only'
t $R inspect 0 Bash  'git ls-files --others --exclude-standard'
t $R inspect 0 Bash  'cd packages/api && git grep -n "from .drizzle" -- src/modules | head -20'
t $R inspect 0 Bash  'git status --porcelain 2>/dev/null | wc -l'
t $R inspect 0 Bash  'find src -name "*.ts" -newer package.json'
t $R inspect 0 Bash  'BASE=$(git merge-base HEAD origin/main) && git diff --name-only "$BASE"'
t $R inspect 2 Bash  'BASE=x git diff'
t $R inspect 2 Bash  'X=$(rm -rf y)'
t $R inspect 2 Bash  'git diff --output=a'
t $R inspect 2 Bash  'git checkout main'
t $R inspect 2 Bash  'pnpm test'
t $R inspect 2 Bash  'cat a > b'
t $R inspect 2 Bash  'cat a & rm b'
t $R inspect 2 Bash  'find . -name x -delete'
t $R inspect 2 Bash  'sort -o out.txt in.txt'
t $R inspect 2 Bash  'GIT_EXTERNAL_DIFF=x git diff'
t $R inspect 2 Edit  'docs/x.md'
t $R inspect 0 Read  'src/app.ts'

# --- readonly verify ---
t $R verify 0 Bash  'pnpm test'
t $R verify 0 Bash  'cd packages/web && npm test -- src/a.test.ts 2>&1 | tail -30'
t $R verify 0 Bash  'pnpm exec vitest run .it.test'
t $R verify 0 Bash  "npx vitest run --exclude '**/*.it.test.ts' 2>&1 | tail -30"
t $R verify 0 Bash  'npm run typecheck && yarn jest'
t $R verify 0 Bash  'pnpm exec tsc -p packages/api --noEmit'
t $R verify 0 Bash  'docker info >/dev/null 2>&1'
t $R verify 0 Bash  'make typecheck'                             # verify command from config
t $R verify 0 Bash  'pnpm --filter api test -- src/a.test.ts'    # config command + extra args
t $R verify 2 Bash  'make deploy'
t $R verify 2 Bash  'pnpm add x'
t $R verify 2 Bash  'pnpm exec vitest'
t $R verify 2 Bash  'pnpm exec vitest run -u'
t $R verify 2 Bash  'npx jest --coverage'
t $R verify 2 Bash  'pnpm db:migrate'
t $R verify 2 Write 'test/x.test.ts'

# --- no jq: block our agent, never anyone else ---
NOJQ="$(mktemp -d)"
for c in bash cat grep sed dirname basename tr mkdir pwd; do ln -s "$(type -P "$c")" "$NOJQ/$c"; done
nj() {  # nj <guard> <args> <expected> <agent_type|''>
  local json actual
  json='{"tool_name":"Bash","tool_input":{"command":"ls"}'
  [ -n "$4" ] && json="$json,\"agent_type\": \"$4\""
  json="$json}"
  # shellcheck disable=SC2086
  printf '%s' "$json" | PATH="$NOJQ" "$here/$1" $2 >/dev/null 2>&1; actual=$?
  if [ "$actual" = "$3" ]; then pass=$((pass+1)); printf 'PASS  %-18s %-36s no jq\n' "${1%.sh}" "$2 [${4:-main}]"
  else fail=$((fail+1)); printf 'FAIL  %-18s %-36s no jq  (expected %s, got %s)\n' "${1%.sh}" "$2 [${4:-main}]" "$3" "$actual"; fi
}
nj $I "$IMPL" 2 "$IMPL"
nj $I "$IMPL" 2 'implementer'
nj $I "$IMPL" 0 'research-tools:researcher'
nj $I "$IMPL" 0 ''
nj $R "verify $VER" 2 "$VER"
nj $R "verify $VER" 0 ''
nj $W "spec-creator $SPEC" 2 "$SPEC"
nj $W "spec-creator $SPEC" 0 "$IMPL"
rm -rf "$NOJQ"

echo "---"
echo "passed: $pass  failed: $fail"
[ "$fail" -eq 0 ]
