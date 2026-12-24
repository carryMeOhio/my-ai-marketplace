#!/usr/bin/env bash
# PreToolUse guard for write-capable, path-scoped agents. Registered as a plugin-level hook,
# so it runs for every tool call in the session and acts only when the caller is the agent it protects.
#
#   write-scope-guard.sh <profile> [agent_type]
#     profile    spec-creator -> may write *.md under ONE spec root per session (module lock),
#                                plus any spec root's README.md (the ID registry). Bash is read-only.
#     agent_type e.g. sdd-engineering:spec-creator (the bare name also matches). Omit to always apply.
#
# Spec roots come from $CLAUDE_PROJECT_DIR/.claude/sdd-engineering.json:
#   "specRoots": ["docs/specs", "packages/api/specs"]      default: ["docs/specs"]
# Layering: implementer-guard.sh runs first (VCS, installs, DB, secrets, .claude/ ...), then the path allowlist.
# Input: hook JSON on stdin. Exit 2 = block (stderr is shown to the agent). Exit 0 = allow.
# Compatible with macOS bash 3.2 (no realpath -m: paths are normalised in pure bash).
set -u

profile="${1:-}"
want="${2:-}"
here="$(cd "$(dirname "$0")" && pwd)"

case "$profile" in
  spec-creator) report="Spec Report" ;;
  *) echo "write-scope-guard: blocked: unknown profile '$profile'." >&2; exit 2 ;;
esac

block() {
  echo "write-scope-guard($profile): blocked: $1. Stop and report this in the $report (Blockers) instead of working around it." >&2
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
[ -z "$tool" ] && block "hook input has no tool_name"

project_dir="${CLAUDE_PROJECT_DIR:-$(printf '%s' "$input" | jq -r '.cwd // empty')}"
[ -z "$project_dir" ] && project_dir="$(pwd)"
project_dir="$(cd "$project_dir" 2>/dev/null && pwd -P)" || block "project directory $project_dir does not exist"

# spec-creator's Bash is strictly read-only.
if [ "$tool" = "Bash" ]; then
  printf '%s' "$input" | CLAUDE_PROJECT_DIR="$project_dir" "$here/readonly-guard.sh" inspect
  exit $?
fi

# Base layer: everything the implementer may not do, this agent may not do either.
printf '%s' "$input" | GUARD_REPORT="$report" CLAUDE_PROJECT_DIR="$project_dir" "$here/implementer-guard.sh" || exit 2

# Collapse ., .. and duplicate slashes; resolve symlinks in the deepest existing parent dir.
normalize() {
  local p="$1" seg out="" dir rest=""
  case "$p" in /*) ;; *) p="$project_dir/$p" ;; esac
  local IFS='/'
  set -f
  for seg in $p; do
    case "$seg" in
      ''|.) ;;
      ..) out="${out%/*}" ;;
      *) out="$out/$seg" ;;
    esac
  done
  set +f
  unset IFS
  [ -z "$out" ] && out="/"
  dir="$out"
  while [ "$dir" != "/" ] && [ ! -d "$dir" ]; do
    rest="/${dir##*/}$rest"
    dir="${dir%/*}"
    [ -z "$dir" ] && dir="/"
  done
  dir="$(cd "$dir" 2>/dev/null && pwd -P)" || dir="$dir"
  [ "$dir" = "/" ] && dir=""
  printf '%s' "$dir$rest"
}

config="$project_dir/.claude/sdd-engineering.json"
roots="docs/specs"
if [ -f "$config" ]; then
  r="$(jq -r '(.specRoots // ["docs/specs"])[] | select(type == "string") | sub("/+$"; "")' "$config" 2>/dev/null)" \
    || block "unparseable .claude/sdd-engineering.json"
  [ -n "$r" ] && roots="$r"
fi

case "$tool" in
  NotebookEdit) block "NotebookEdit is not allowed" ;;

  Edit|Write|MultiEdit)
    path="$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')"
    [ -z "$path" ] && block "$tool call without file_path"
    abs="$(normalize "$path")"
    case "$abs" in
      "$project_dir"/*) rel="${abs#"$project_dir"/}" ;;
      *) block "write outside the project directory ($path)" ;;
    esac

    case "$rel" in
      *.md) ;;
      *) block "spec-creator may write only Markdown (*.md), not $rel" ;;
    esac

    root=""
    while IFS= read -r candidate; do
      [ -z "$candidate" ] && continue
      case "$rel" in "$candidate"/*) root="$candidate"; break ;; esac
    done <<EOF
$roots
EOF
    [ -z "$root" ] && block "spec-creator may write only under the spec roots ($(printf '%s' "$roots" | tr '\n' ' ' | sed 's/ $//')), not $rel. Add a root to specRoots in .claude/sdd-engineering.json if needed"

    # Each root's README.md is the shared ID registry, so it is always writable.
    [ "$rel" = "$root/README.md" ] && exit 0

    # Module lock: the first spec write of a session pins the session to that spec root.
    session="$(printf '%s' "$input" | jq -r '.session_id // empty')"
    [ -z "$session" ] && block "hook input has no session_id, cannot enforce the module lock"
    agent="$(printf '%s' "$input" | jq -r '.agent_id // empty')"
    key="$(printf '%s' "${session}-${agent:-main}" | tr -c 'A-Za-z0-9_-' '_')"
    lock_dir="${SPEC_LOCK_DIR:-${TMPDIR:-/tmp}/sdd-spec-lock}"
    mkdir -p "$lock_dir" 2>/dev/null || block "cannot create lock dir $lock_dir"
    lock="$lock_dir/$key"
    if [ -f "$lock" ]; then
      locked="$(cat "$lock")"
      [ "$locked" = "$root" ] && exit 0
      block "this session is locked to $locked/; $rel is in another spec root. One module per session: return the spec for this module and start a new session for $root"
    fi
    printf '%s' "$root" > "$lock" || block "cannot write lock file $lock"
    exit 0
    ;;
esac

exit 0
