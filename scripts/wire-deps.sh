#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  wire-deps.sh <owner/repo> blocked-by <issue#> <blocker#> [<blocker#> ...]
  wire-deps.sh <owner/repo> sub-issue  <parent#> <child#> [<child#> ...]
  wire-deps.sh <owner/repo> link-pr    <issue#> <pr#> [<pr#> ...]

Wire native GitHub issue dependencies (addBlockedBy), parent/sub-issue rollups
(addSubIssue), or PR-to-issue closing links (addCloseIssueReferences).

Examples:
  ./scripts/wire-deps.sh thomas-whitley/my-repo blocked-by 12 10 11
  ./scripts/wire-deps.sh thomas-whitley/my-repo sub-issue 5 10 11 12
  ./scripts/wire-deps.sh thomas-whitley/my-repo link-pr 10 42
EOF
}

if [[ $# -lt 4 ]] || [[ "${1:-}" == "-h" ]] || [[ "${1:-}" == "--help" ]]; then
  usage
  exit $([[ "${1:-}" == "-h" || "${1:-}" == "--help" ]] && echo 0 || echo 2)
fi

command -v gh >/dev/null || { echo "Error: gh CLI is required." >&2; exit 1; }
command -v jq >/dev/null || { echo "Error: jq is required." >&2; exit 1; }

REPO="$1"
MODE="$2"
TARGET_NUM="$3"
shift 3
OTHER_NUMS=("$@")

OWNER="${REPO%%/*}"
NAME="${REPO#*/}"

get_issue_id() {
  gh api graphql \
    -f owner="$OWNER" \
    -f name="$NAME" \
    -F num="$1" \
    -f query='query($owner: String!, $name: String!, $num: Int!) {
      repository(owner: $owner, name: $name) { issue(number: $num) { id } }
    }' --jq '.data.repository.issue.id'
}

get_pr_id() {
  gh api graphql \
    -f owner="$OWNER" \
    -f name="$NAME" \
    -F num="$1" \
    -f query='query($owner: String!, $name: String!, $num: Int!) {
      repository(owner: $owner, name: $name) { pullRequest(number: $num) { id } }
    }' --jq '.data.repository.pullRequest.id'
}

TARGET_ID="$(get_issue_id "$TARGET_NUM")"
if [[ -z "$TARGET_ID" || "$TARGET_ID" == "null" ]]; then
  echo "Error: issue #${TARGET_NUM} not found in ${REPO}." >&2
  exit 1
fi

case "$MODE" in
  blocked-by)
    for b in "${OTHER_NUMS[@]}"; do
      BID="$(get_issue_id "$b")"
      gh api graphql \
        -f issueId="$TARGET_ID" \
        -f blockingIssueId="$BID" \
        -f query='mutation($issueId: ID!, $blockingIssueId: ID!) {
          addBlockedBy(input: { issueId: $issueId, blockingIssueId: $blockingIssueId }) {
            issue { number }
            blockingIssue { number }
          }
        }' >/dev/null
      echo "Wired: #${TARGET_NUM} is blocked by #${b}"
    done
    ;;
  sub-issue)
    for c in "${OTHER_NUMS[@]}"; do
      CID="$(get_issue_id "$c")"
      gh api graphql \
        -f parentId="$TARGET_ID" \
        -f childId="$CID" \
        -f query='mutation($parentId: ID!, $childId: ID!) {
          addSubIssue(input: { issueId: $parentId, subIssueId: $childId }) {
            issue { number }
            subIssue { number }
          }
        }' >/dev/null
      echo "Wired: #${c} is a sub-issue of #${TARGET_NUM}"
    done
    ;;
  link-pr)
    PR_IDS_JSON="["
    first=1
    for p in "${OTHER_NUMS[@]}"; do
      PID="$(get_pr_id "$p")"
      [[ $first -eq 0 ]] && PR_IDS_JSON+=","
      PR_IDS_JSON+="\"${PID}\""
      first=0
    done
    PR_IDS_JSON+="]"
    gh api graphql \
      -f query="mutation {
        addCloseIssueReferences(input: { issueId: \"${TARGET_ID}\", pullRequestIds: ${PR_IDS_JSON} }) {
          issue { number }
        }
      }" >/dev/null
    echo "Linked PR(s) ${OTHER_NUMS[*]} -> issue #${TARGET_NUM}"
    ;;
  *)
    echo "Error: unknown mode '${MODE}'. Expected blocked-by, sub-issue, or link-pr." >&2
    usage >&2
    exit 2
    ;;
esac
