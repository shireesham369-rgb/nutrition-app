#!/usr/bin/env bash
# Publishes static files to one folder of the gh-pages branch, leaving every
# other folder untouched. Runs only on already-built files, never on PR code.
#
#   publish-pages.sh root <dir>              production: replace everything except pr-preview/
#   publish-pages.sh preview <n> <dir>       replace only pr-preview/pr-<n>/
#   publish-pages.sh remove-preview <n>      delete only pr-preview/pr-<n>/
#
# Needs GH_TOKEN and GITHUB_REPOSITORY. Concurrent runs are serialised by the
# workflows' concurrency groups; a fresh clone and retry covers any race.
set -euo pipefail

mode=$1
case "$mode" in
  root) src=$(realpath "$2"); target=""; msg="Deploy production" ;;
  preview) n=$2; src=$(realpath "$3"); target="pr-preview/pr-$n"; msg="Deploy preview for PR #$n" ;;
  remove-preview) n=$2; src=""; target="pr-preview/pr-$n"; msg="Remove preview for PR #$n" ;;
  *) echo "unknown mode $mode" >&2; exit 2 ;;
esac
[[ "$mode" == root || "$n" =~ ^[0-9]+$ ]] || { echo "bad PR number" >&2; exit 2; }

auth="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GH_TOKEN" | base64 -w0)"
url="${PAGES_REMOTE:-https://github.com/${GITHUB_REPOSITORY}.git}"
git config --global user.name "github-actions[bot]"
git config --global user.email "41898282+github-actions[bot]@users.noreply.github.com"

for attempt in 1 2 3 4; do
  work=$(mktemp -d)
  if git -c http.extraheader="$auth" ls-remote --exit-code --heads "$url" gh-pages >/dev/null; then
    git -c http.extraheader="$auth" clone -q --depth 1 --branch gh-pages "$url" "$work"
  else
    git init -q -b gh-pages "$work"
  fi
  cd "$work"

  if [[ "$mode" == root ]]; then
    find . -mindepth 1 -maxdepth 1 ! -name .git ! -name pr-preview -exec rm -rf {} +
    cp -R "$src"/. .
  else
    rm -rf "$target"
    if [[ -n "$src" ]]; then mkdir -p "$target" && cp -R "$src"/. "$target"/; fi
    # Pages serves only the site-root 404.html, which routes deep links for
    # production and every preview. Seed it until production is first deployed.
    if [[ -n "$src" && ! -e 404.html && -e "$src/404.html" ]]; then cp "$src/404.html" 404.html; fi
  fi
  touch .nojekyll

  git add -A
  if git diff --cached --quiet; then echo "Nothing to publish."; exit 0; fi
  git commit -q -m "$msg"
  if git -c http.extraheader="$auth" push -q "$url" HEAD:gh-pages; then echo "$msg: done."; exit 0; fi
  echo "Push rejected (attempt $attempt), retrying." >&2
  cd / && rm -rf "$work" && sleep $((attempt * 5))
done
exit 1
