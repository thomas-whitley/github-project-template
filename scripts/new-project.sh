#!/usr/bin/env bash
set -euo pipefail

SOURCE_OWNER="${PROJECT_TEMPLATE_OWNER:-@me}"
SOURCE_NUMBER="${PROJECT_TEMPLATE_NUMBER:-1}"
TARGET_OWNER="${PROJECT_TARGET_OWNER:-@me}"
LINK_REPO=""
STREAMS_CSV=""
TITLE=""

usage() {
  cat <<'EOF'
Usage: new-project.sh "<Project Title>" [options]

Clone the standard Phases x Streams x Waves GitHub Project Template.

Options:
  --target-owner <login>   Owner for the new project (default: @me)
  --source-owner <login>   Template project owner (default: @me)
  --source-number <num>    Template project number (default: 1)
  --repo <owner/repo>      Link a repository to the newly created project
  --streams <csv>          Rename Stream lanes (comma-separated, up to 4 lanes;
                           "Spec & Decisions" is appended automatically)
  -h, --help               Show this help

Examples:
  ./scripts/new-project.sh "Payments v2" --repo thomas-whitley/payments
  ./scripts/new-project.sh "Payments v2" \
    --repo thomas-whitley/payments \
    --streams "Backend & DB,UX & Frontend,Infra & Ops,Verification"
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target-owner) TARGET_OWNER="$2"; shift 2 ;;
    --source-owner) SOURCE_OWNER="$2"; shift 2 ;;
    --source-number) SOURCE_NUMBER="$2"; shift 2 ;;
    --repo) LINK_REPO="$2"; shift 2 ;;
    --streams) STREAMS_CSV="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    -*) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
    *)
      if [[ -z "$TITLE" ]]; then
        TITLE="$1"; shift
      else
        echo "Unexpected argument: $1" >&2; usage >&2; exit 2
      fi
      ;;
  esac
done

if [[ -z "$TITLE" ]]; then
  echo "Error: project title is required." >&2
  usage >&2
  exit 2
fi

command -v gh >/dev/null || { echo "Error: gh CLI is required." >&2; exit 1; }
command -v jq >/dev/null || { echo "Error: jq is required." >&2; exit 1; }

echo "Cloning ${SOURCE_OWNER} project #${SOURCE_NUMBER} -> ${TARGET_OWNER} (${TITLE})..."
CREATED_JSON="$(gh project copy "$SOURCE_NUMBER" \
  --source-owner "$SOURCE_OWNER" \
  --target-owner "$TARGET_OWNER" \
  --title "$TITLE" \
  --format json)"

NEW_NUM="$(echo "$CREATED_JSON" | jq -r '.number')"
NEW_URL="$(echo "$CREATED_JSON" | jq -r '.url')"
RESOLVED_OWNER="$TARGET_OWNER"
if [[ "$RESOLVED_OWNER" == "@me" ]]; then
  RESOLVED_OWNER="$(gh api user --jq '.login')"
fi
echo "Created project #${NEW_NUM}: ${NEW_URL}"

if [[ -n "$LINK_REPO" ]]; then
  echo "Linking repository ${LINK_REPO}..."
  gh project link "$NEW_NUM" --owner "$TARGET_OWNER" --repo "$LINK_REPO" >/dev/null
fi

if [[ -n "$STREAMS_CSV" ]]; then
  echo "Waiting for copied custom fields to finish provisioning..."
  STREAM_FIELD_ID=""
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    STREAM_FIELD_ID="$(gh project field-list "$NEW_NUM" --owner "$TARGET_OWNER" --format json \
      | jq -r '.fields[] | select(.name == "Stream") | .id // empty')"
    [[ -n "$STREAM_FIELD_ID" ]] && break
    sleep 1
  done

  if [[ -z "$STREAM_FIELD_ID" ]]; then
    echo "Warning: Stream field not ready yet; rename Stream options manually in project settings." >&2
  else
    IFS=',' read -r -a RAW_STREAMS <<< "$STREAMS_CSV"
    COLORS=("BLUE" "GREEN" "PURPLE" "ORANGE" "PINK" "RED")
    OPTIONS_GQL=""
    idx=0
    for s in "${RAW_STREAMS[@]}"; do
      trimmed="$(echo "$s" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
      [[ -z "$trimmed" ]] && continue
      color="${COLORS[$((idx % ${#COLORS[@]}))]}"
      escaped="$(printf '%s' "$trimmed" | jq -Rs .)"
      OPTIONS_GQL+="{ name: ${escaped}, color: ${color}, description: \"Parallel execution lane\" }, "
      idx=$((idx + 1))
    done
    OPTIONS_GQL+="{ name: \"Spec & Decisions\", color: GRAY, description: \"Parent epics, decisions, and reference notes\" }"

    gh api graphql -f query="
      mutation {
        updateProjectV2Field(input: {
          fieldId: \"${STREAM_FIELD_ID}\",
          name: \"Stream\",
          singleSelectOptions: [ ${OPTIONS_GQL} ]
        }) {
          projectV2Field { ... on ProjectV2SingleSelectField { name options { name color } } }
        }
      }" >/dev/null
    echo "Updated Stream options."
  fi
fi

cat <<EOF

Next steps:
  1. Open ${NEW_URL} and verify built-in Workflows (Auto-add sub-issues, Auto-close issue, Item added -> Spec Review, Item closed -> Done, Item reopened -> In Progress, PR linked -> In Progress, PR merged -> Done) and Insights charts.
  2. Paste templates/project-readme.md into the project README with your Exec Charter, Stream x Wave matrix, and Mermaid dependency graph.
  3. Add issues with: gh project item-add ${NEW_NUM} --owner ${TARGET_OWNER} --url <issue-url>
  4. Wire native dependencies with: ./scripts/wire-deps.sh <owner/repo> blocked-by <issue#> <blocker#...>
  5. Audit Stream x Wave caps (<= 18h) & flow metrics with: node scripts/calibrate-project.mjs --owner ${RESOLVED_OWNER} --project ${NEW_NUM} --engineers 1
EOF
