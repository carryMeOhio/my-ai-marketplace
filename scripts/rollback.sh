#!/usr/bin/env bash
# Roll back plugin changes on main by opening a revert pull request.
#
#   scripts/rollback.sh [--dry-run] <commit>       revert one commit
#   scripts/rollback.sh [--dry-run] <release-tag>  restore plugins to that release
#
# A commit is reverted with `git revert`. A tag restores `.claude-plugin/` and
# `plugins/` to their state at the tag, in one commit, and leaves docs and
# scripts alone. Either way the result goes to a new branch and a pull request:
# nothing is pushed to main, and history is never rewritten.
#
# Plugins are versioned, and users only get a change when the version changes.
# So every plugin the rollback touches is then released as the next patch above
# its version on origin/main (e.g. main has 1.2.0, the restored content ships as
# 1.2.1), with a CHANGELOG entry. Restored old version numbers are never published.
#
# See docs/RELEASES.md for the full procedure.

set -euo pipefail

PLUGIN_PATHS=(.claude-plugin plugins)

usage() {
  sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

die() {
  echo "error: $*" >&2
  exit 1
}

dry_run=false
target=""
for arg in "$@"; do
  case "$arg" in
    --dry-run) dry_run=true ;;
    -h | --help) usage 0 ;;
    -*) die "unknown option: $arg" ;;
    *)
      [[ -z "$target" ]] || die "give only one target"
      target="$arg"
      ;;
  esac
done
[[ -n "$target" ]] || usage 1

cd "$(git rev-parse --show-toplevel)"

git fetch --quiet origin main --tags

if git show-ref --verify --quiet "refs/tags/$target"; then
  mode=tag
  target_sha=$(git rev-parse "$target^{commit}")
elif target_sha=$(git rev-parse --verify --quiet "$target^{commit}"); then
  mode=commit
else
  die "'$target' is neither a tag nor a commit"
fi

git merge-base --is-ancestor "$target_sha" origin/main ||
  die "'$target' is not on origin/main"

if [[ "$mode" == tag ]]; then
  [[ "$target_sha" != "$(git rev-parse origin/main)" ]] ||
    die "origin/main is already at '$target'; nothing to roll back"
  echo "Commits on origin/main after $target that touch plugins:"
  changes=$(git log --oneline "$target_sha..origin/main" -- "${PLUGIN_PATHS[@]}")
  [[ -n "$changes" ]] || die "no plugin changes since '$target'; nothing to roll back"
  echo "$changes"
  echo
  echo "Diff that the rollback will apply:"
  git diff --stat origin/main "$target_sha" -- "${PLUGIN_PATHS[@]}"
else
  echo "Commit to revert:"
  git log -1 --oneline "$target_sha"
fi

if $dry_run; then
  echo
  echo "Dry run: nothing changed."
  exit 0
fi

command -v gh >/dev/null || die "gh is not installed"
command -v claude >/dev/null || die "claude is not installed"
command -v node >/dev/null || die "node is not installed"
[[ -z "$(git status --porcelain)" ]] || die "working tree is not clean; commit or stash first"

branch="rollback/${target:0:20}-$(date +%Y%m%d-%H%M%S)"
branch=${branch//[^A-Za-z0-9._\/-]/-}
git switch --quiet -c "$branch" origin/main
echo
echo "Created branch $branch"

if [[ "$mode" == tag ]]; then
  git restore --source="$target_sha" --staged --worktree -- "${PLUGIN_PATHS[@]}"
  git commit --quiet -m "revert: roll back plugins to $target" \
    -m "Restores ${PLUGIN_PATHS[*]} to $target ($target_sha). Reverted commits:" \
    -m "$changes"
else
  revert_args=(--no-edit)
  # A merge commit has more than one parent; revert against the first (main).
  if [[ $(git rev-list --parents -n 1 "$target_sha" | wc -w) -gt 2 ]]; then
    revert_args+=(-m 1)
  fi
  if ! git revert "${revert_args[@]}" "$target_sha"; then
    echo >&2
    echo "The revert has conflicts. Either resolve them, then run" >&2
    echo "  git revert --continue && git push -u origin $branch && gh pr create" >&2
    echo "or give up with" >&2
    echo "  git revert --abort && git switch main && git branch -D $branch" >&2
    exit 1
  fi
fi

# Release every touched plugin as the next patch above its version on origin/main.
echo
echo "Bumping versions..."
bumped=""
for name in $(git diff --name-only origin/main HEAD -- plugins | cut -d/ -f2 | sort -u); do
  main_version=$(git show "origin/main:plugins/$name/.claude-plugin/plugin.json" 2>/dev/null |
    node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).version||"")}catch{}})')
  if [[ -z "$main_version" ]]; then
    echo "  $name: not versioned on origin/main (added or removed by the rollback); check it by hand"
    continue
  fi
  [[ -f "plugins/$name/.claude-plugin/plugin.json" ]] || { echo "  $name: removed by the rollback; add a renames entry by hand"; continue; }
  # Keep the release history: the changelog moves forward even when the content goes back.
  git restore --source=origin/main --worktree -- "plugins/$name/CHANGELOG.md" 2>/dev/null || true
  node scripts/bump-version.mjs "$name" patch --from "$main_version" --section Reverted \
    --note "Rolled back: $([[ "$mode" == tag ]] && echo "plugin content restored to $target" || echo "reverted $(git log -1 --format='%h %s' "$target_sha")")."
  bumped="$bumped $name"
done
if [[ -n "$bumped" ]]; then
  git add .claude-plugin plugins
  git commit --quiet -m "chore: release rolled-back plugins as new patch versions" -m "Plugins:$bumped"
fi

echo
echo "Validating..."
claude plugin validate --strict .
for plugin in plugins/*/; do
  claude plugin validate --strict "$plugin"
done
node scripts/check-plugins.mjs

git push --quiet -u origin "$branch"

if [[ "$mode" == tag ]]; then
  title="revert: roll back plugins to $target"
  body="Restores \`.claude-plugin/\` and \`plugins/\` to \`$target\` (\`$target_sha\`).

Reverted commits:

\`\`\`
$changes
\`\`\`"
else
  title="revert: $(git log -1 --format=%s "$target_sha")"
  body="Reverts \`$target_sha\`."
fi
body="$body

Versions bumped (next patch above origin/main):${bumped:- none}

Check the \`marketplace.json\` diff: keep any \`renames\` entries, and check that dependency ranges still match.
After merging, tell users to update (see docs/RELEASES.md)."

gh pr create --base main --head "$branch" --title "$title" --body "$body"
