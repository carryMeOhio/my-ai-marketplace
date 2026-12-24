#!/usr/bin/env bash
# PreToolUse guard for the sdd-engineering `implementer` agent. Registered as a plugin-level hook,
# so it runs for every tool call in the session and acts only when the caller is the implementer.
# write-scope-guard.sh also runs it, without an agent filter, as its base layer.
#
#   implementer-guard.sh [agent_type]
#     agent_type e.g. sdd-engineering:implementer (the bare name also matches). Omit to always apply.
#
# Denylist: git/gh state changes, package installs, DB migrate/seed/push, docker teardown,
# network commands, secrets and .env access, and writes outside the project or into
# .git/, .claude/, lockfiles, env files and the project's protectedPaths.
# Project config (optional): $CLAUDE_PROJECT_DIR/.claude/sdd-engineering.json
#   "protectedPaths": ["migrations/meta/*", "vendor/*"]   bash glob patterns, relative to the project root
# Input: hook JSON on stdin. Exit 2 = block (stderr is shown to the agent). Exit 0 = allow.
# Compatible with macOS bash 3.2.
set -u

want="${1:-}"

block() {
  echo "implementer-guard: blocked: $1. Stop and report this in the ${GUARD_REPORT:-Implementation Report} (Blockers) instead of working around it." >&2
  exit 2
}

input="$(cat)"

# --- is this call ours? ---------------------------------------------------
if [ -n "$want" ]; then
  if command -v jq >/dev/null 2>&1; then
    atype="$(printf '%s' "$input" | jq -r '.agent_type // empty' 2>/dev/null)" || atype=""
    case "$atype" in
      "$want"|"${want#*:}") ;;
      *) exit 0 ;;
    esac
  else
    printf '%s' "$input" | grep -Eq "\"agent_type\"[[:space:]]*:[[:space:]]*\"($want|${want#*:})\"" \
      && block "jq is not installed, cannot inspect the tool call"
    exit 0
  fi
fi

command -v jq >/dev/null 2>&1 || block "jq is not installed, cannot inspect the tool call"
tool="$(printf '%s' "$input" | jq -r '.tool_name // empty' 2>/dev/null)" || block "unparseable hook input"

project_dir="${CLAUDE_PROJECT_DIR:-$(printf '%s' "$input" | jq -r '.cwd // empty')}"
[ -z "$project_dir" ] && project_dir="$(pwd)"
config="$project_dir/.claude/sdd-engineering.json"

# Token boundary: start of string or a shell separator/space before the word.
B='(^|[[:space:];&|(`])'

case "$tool" in
  Bash)
    cmd="$(printf '%s' "$input" | jq -r '.tool_input.command // empty')"

    # VCS / publishing
    printf '%s' "$cmd" | grep -Eq "${B}git[[:space:]]+(-C[[:space:]]+[^[:space:]]+[[:space:]]+)?(commit|push|pull|fetch|merge|rebase|reset|checkout|switch|restore|stash|tag|clean|cherry-pick|revert|am|apply|branch[[:space:]]+-[dDmM])([[:space:]]|$)" \
      && block "git state-changing command (the caller handles git)"
    printf '%s' "$cmd" | grep -Eq "${B}gh([[:space:]]|$)" && block "GitHub CLI"

    # Destructive file ops
    printf '%s' "$cmd" | grep -Eq "${B}rm[[:space:]]+(-[a-zA-Z]*[rR][a-zA-Z]*[fF]|-[a-zA-Z]*[fF][a-zA-Z]*[rR]|-r[[:space:]]+-f|-f[[:space:]]+-r|--recursive)" \
      && block "recursive delete"

    # Docker / services
    printf '%s' "$cmd" | grep -Eq "${B}docker([[:space:]]+compose)?[[:space:]]+(down|rm|kill|stop|prune|system|volume|network)" \
      && block "docker teardown"

    # Database mutations (integration tests bring their own database)
    printf '%s' "$cmd" | grep -Eq "db:(migrate|seed|push|reset|drop)|drizzle-kit[[:space:]]+(push|migrate|drop)|prisma[[:space:]]+(migrate|db[[:space:]]+push)" \
      && block "database migrate/seed/push"

    # Package installs / lockfile changes
    printf '%s' "$cmd" | grep -Eq "${B}pnpm[[:space:]]+(add|install|i|remove|rm|uninstall|update|up|upgrade|dlx|link|unlink)([[:space:]]|$)" \
      && block "pnpm install/add/remove (no dependency changes unless the plan says so; ask the caller)"
    printf '%s' "$cmd" | grep -Eq "${B}npm[[:space:]]+(install|i|ci|add|uninstall|remove|rm|update|up|link|publish)([[:space:]]|$)" \
      && block "npm install/ci/publish"
    printf '%s' "$cmd" | grep -Eq "${B}(yarn|bun)[[:space:]]+(add|install|remove|upgrade|up|link|publish|dlx)([[:space:]]|$)" \
      && block "yarn/bun install/add/remove"
    printf '%s' "$cmd" | grep -Eq "${B}(pip3?|uv|poetry|cargo|go)[[:space:]]+(install|add|get)([[:space:]]|$)" \
      && block "package install"
    printf '%s' "$cmd" | grep -Eq "${B}npx[[:space:]]+(-y|--yes)" && block "npx auto-install"

    # Network / secrets
    printf '%s' "$cmd" | grep -Eq "${B}(curl|wget|nc|ssh|scp)([[:space:]]|$)" && block "network command"
    printf '%s' "$cmd" | grep -Eq "secrets\.json|\.ssh/|\.aws/|\.npmrc" && block "secrets access"
    printf '%s' "$cmd" | grep -Eq "${B}(cat|less|more|head|tail|bat|source|cp|mv|grep|rg|sed|awk|xargs)[[:space:]]+([^|;&]*[[:space:]])?[^[:space:]|;&]*\.env(\.[A-Za-z0-9_-]+)?([[:space:]]|$)" \
      && block "secrets or .env access"
    ;;

  Edit|Write|MultiEdit|NotebookEdit)
    path="$(printf '%s' "$input" | jq -r '.tool_input.file_path // .tool_input.notebook_path // empty')"
    [ -z "$path" ] && exit 0
    case "$path" in
      /*) abs="$path" ;;
      *)  abs="$project_dir/$path" ;;
    esac
    case "$abs" in
      *'/../'*|*'/..') block "path with '..' ($path); use a normalised path inside the project" ;;
    esac
    case "$abs" in
      "$project_dir"/*) rel="${abs#"$project_dir"/}" ;;
      *) block "write outside the project directory ($path)" ;;
    esac
    base="$(basename "$abs")"
    case "$base" in
      .env.example|.env.sample|.env.template) ;;
      .env|.env.*) block "write to env file ($path)" ;;
      pnpm-lock.yaml|package-lock.json|yarn.lock|bun.lockb|bun.lock|npm-shrinkwrap.json) block "lockfile edit ($path)" ;;
      secrets.json|.npmrc) block "write to a secrets file ($path)" ;;
    esac
    case "$rel" in
      .claude/*) block "edit of agent/skill/settings config ($path)" ;;
      .git/*) block "write inside .git ($path)" ;;
    esac
    if [ -f "$config" ]; then
      patterns="$(jq -r '(.protectedPaths // [])[] | select(type == "string")' "$config" 2>/dev/null)" \
        || block "unparseable .claude/sdd-engineering.json"
      while IFS= read -r pat; do
        [ -z "$pat" ] && continue
        # shellcheck disable=SC2254
        case "$rel" in $pat) block "write to a protected path ($path matches \"$pat\" in .claude/sdd-engineering.json)" ;; esac
      done <<EOF
$patterns
EOF
    fi
    ;;
esac

exit 0
