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
# See docs/RELEASES.md for the full procedure.

set -euo pipefail

PLUGIN_PATHS=(.claude-plugin plugins)

usage() {
  sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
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

echo
echo "Validating..."
claude plugin validate .
for plugin in plugins/*/; do
  claude plugin validate "$plugin"
done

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

Check the \`marketplace.json\` diff: keep any \`renames\` entries.
After merging, tell users to update (see docs/RELEASES.md)."

gh pr create --base main --head "$branch" --title "$title" --body "$body"
