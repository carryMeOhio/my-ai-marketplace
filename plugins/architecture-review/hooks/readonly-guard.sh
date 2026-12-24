#!/usr/bin/env bash
# PreToolUse guard for read-only agents. Registered as a plugin-level hook, so it runs for
# every tool call in the session and acts only when the caller is the agent it protects.
#
#   readonly-guard.sh <profile> [agent_type]
#     profile    inspect  -> read-only git and inspection commands
#                verify   -> inspect + test and typecheck commands (no snapshot updates,
#                            coverage or watch mode) + the commands in .claude/sdd-engineering.json "verify"
#     agent_type e.g. architecture-review:architecture-reviewer. The bare name (architecture-reviewer)
#                also matches, for copies installed as project agents. Omit to always apply (tests).
#
# Input: hook JSON on stdin. Exit 2 = block (stderr is shown to the agent). Exit 0 = allow.
# Allowlist, fail-closed for the protected agent: any Bash segment not matching the profile is blocked.
# Compatible with macOS bash 3.2.
#
# This file is identical in plugins/architecture-review/hooks and plugins/sdd-engineering/hooks.
# CI checks that the two copies match; edit both.
set -u

profile="${1:-inspect}"
want="${2:-}"

block() {
  echo "readonly-guard($profile): blocked: $1. Record it under the report's blocked / NOT VERIFIABLE section; do not work around it." >&2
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
    # Without jq we can't parse the input. Block only if it names our agent; never other sessions.
    printf '%s' "$input" | grep -Eq "\"agent_type\"[[:space:]]*:[[:space:]]*\"($want|${want#*:})\"" \
      && block "jq is not installed, cannot inspect the tool call"
    exit 0
  fi
fi

case "$profile" in inspect|verify) ;; *) block "unknown profile '$profile'" ;; esac
command -v jq >/dev/null 2>&1 || block "jq is not installed, cannot inspect the tool call"

tool="$(printf '%s' "$input" | jq -r '.tool_name // empty' 2>/dev/null)" || block "unparseable hook input"
[ -z "$tool" ] && block "hook input has no tool_name"

case "$tool" in
  Edit|Write|MultiEdit|NotebookEdit) block "$tool is not allowed for a read-only agent" ;;
  Bash) ;;
  *) exit 0 ;;
esac

cmd="$(printf '%s' "$input" | jq -r '.tool_input.command // empty')"
[ -z "$cmd" ] && exit 0

# Project verify commands (verify profile only), one per line.
project_dir="${CLAUDE_PROJECT_DIR:-$(printf '%s' "$input" | jq -r '.cwd // empty')}"
[ -z "$project_dir" ] && project_dir="$(pwd)"
extra_verify=""
if [ "$profile" = "verify" ] && [ -f "$project_dir/.claude/sdd-engineering.json" ]; then
  extra_verify="$(jq -r '(.verify // {}) | to_entries[] | .value | select(type == "string" and length > 0)' \
    "$project_dir/.claude/sdd-engineering.json" 2>/dev/null)" || block "unparseable .claude/sdd-engineering.json"
fi

# --- whole-command checks -------------------------------------------------
case "$cmd" in *'`'*) block "backtick command substitution" ;; esac
case "$cmd" in *'<('*|*'>('*) block "process substitution" ;; esac

# Allow only $(git merge-base ...) / $(git rev-parse ...) substitutions; neutralise them, then reject any other $(.
work="$(printf '%s' "$cmd" | sed -E 's/\$\(git (merge-base|rev-parse)[^()$`;&|<>]*\)/SUBST/g')"
case "$work" in *'$('*) block "command substitution other than \$(git merge-base|rev-parse ...)" ;; esac

# Strip harmless redirections, then reject any remaining output redirection.
work="$(printf '%s' "$work" | sed -E 's/[0-9]?>&[0-9]//g; s/[0-9&]?> ?\/dev\/null//g')"
case "$work" in *'>'*) block "output redirection (writes files)" ;; esac

# --- per-segment allowlist -----------------------------------------------
GIT_RO='git( -C [^ ]+)? (log|show|diff|grep|blame|rev-parse|ls-files|status|merge-base)( .*)?'
SIMPLE='(ls|wc|cat|head|tail|grep|jq|pwd|echo|basename|dirname|true)( .*)?'
PM='(pnpm|npm|yarn|bun)'
RUNNER='(pnpm exec |npx |yarn |bunx )?'
VERIFY="(${PM} (run )?(test|typecheck|type-check)( .*)?|${RUNNER}vitest run( .*)?|${RUNNER}jest( .*)?|${RUNNER}tsc( -p [^ ]+| --project [^ ]+)? --noEmit( .*)?|docker info)"

is_extra_verify() {
  local s="$1" v
  [ -z "$extra_verify" ] && return 1
  while IFS= read -r v; do
    [ -z "$v" ] && continue
    case "$s" in "$v"|"$v "*) return 0 ;; esac
  done <<EOF
$extra_verify
EOF
  return 1
}

check_segment() {
  local s="$1"
  # trim
  s="$(printf '%s' "$s" | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//; s/[[:space:]]+/ /g')"
  [ -z "$s" ] && return 0

  # A lone & (background job) would let a second command ride along in one segment.
  case "$s" in *'&'*) block "background operator '&' in: $s" ;; esac

  # Universal denials inside otherwise-allowed commands.
  printf '%s' "$s" | grep -Eq -- '(^| )(--output|--ext-diff|--open-files-in-pager|-O)([ =]|$)' \
    && block "flag that writes files or runs external programs in: $s"

  if printf '%s' "$s" | grep -Eq "^cd( [^ ]+)?$"; then return 0; fi
  # BASE=$(git merge-base ...): only an allowed substitution may be assigned (no VAR=x cmd prefixes).
  if printf '%s' "$s" | grep -Eq '^[A-Za-z_][A-Za-z0-9_]*=SUBST$'; then return 0; fi
  if printf '%s' "$s" | grep -Eq "^git branch --show-current$"; then return 0; fi
  if printf '%s' "$s" | grep -Eq "^${GIT_RO}$"; then return 0; fi
  if printf '%s' "$s" | grep -Eq "^${SIMPLE}$"; then return 0; fi
  if printf '%s' "$s" | grep -Eq '^(sort|uniq)( -[a-zA-Z]+)*$'; then return 0; fi   # pipe filters only (no file args: sort -o / uniq out write)
  if printf '%s' "$s" | grep -Eq '^find( .*)?$'; then
    printf '%s' "$s" | grep -Eq -- '(^| )-(delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)( |$)' \
      && block "find action that writes or executes: $s"
    return 0
  fi

  if [ "$profile" = "verify" ]; then
    if printf '%s' "$s" | grep -Eq "^${VERIFY}$" || is_extra_verify "$s"; then
      printf '%s' "$s" | grep -Eq -- '(^| )(-u|--update|--updateSnapshot|--coverage|--watch|--watchAll|-w)( |=|$)' \
        && block "test flag that writes snapshots/coverage or starts watch mode: $s"
      return 0
    fi
  fi

  block "command not on the $profile allowlist: $s"
}

# Split on && || ; | (fail-closed: quoted separators inside patterns get split too; use the Grep tool for those).
segments="$(printf '%s' "$work" | sed -E 's/(\&\&|\|\||;|\|)/\
/g')"
while IFS= read -r seg; do
  check_segment "$seg"
done <<EOF
$segments
EOF

exit 0
