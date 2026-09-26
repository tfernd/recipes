#!/usr/bin/env bash
# One entry point for everything. Usage: ./run.sh <step> [args]
#
#   format          format Python, HTML, CSS, JS, and the recipe YAML
#   build           validate recipes and write dist/Renault-Fernandes-Recipes.html
#   test            run every test (needs the built HTML, so build first)
#   export          write bilingual Markdown sheets to export/
#   import FILE     bring recipes back from a shared HTML (add --write to apply)
#   all             format -> build -> test -> export   (the default)
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"
export PATH="$HOME/.local/bin:$PATH"

step_format() {
  echo "✨ Formatting Python..."
  uvx --exclude-newer "14 days" ruff format .
  echo "✨ Formatting HTML, CSS, and JS..."
  npx --yes prettier@3 --write \
    "assets/components/**/*.html" \
    "assets/**/*.css" \
    "assets/**/*.js"
  echo "✨ Formatting recipe YAML..."
  uv run scripts/format_yaml.py
}

step_build() {
  echo "🏗️  Building..."
  uv run build.py
}

step_test() {
  echo "🧪 Running tests..."
  uv run --exclude-newer "14 days" --with pytest --with pydantic --with pyyaml pytest tests -q "$@"
}

step_export() {
  echo "📦 Exporting Markdown sheets..."
  uv run scripts/export_md.py
}

step_import() {
  uv run scripts/import_html.py "$@"
}

step="${1:-all}"
[ "$#" -gt 0 ] && shift

case "$step" in
  format) step_format ;;
  build) step_build ;;
  test) step_test "$@" ;;
  export) step_export ;;
  import) step_import "$@" ;;
  all)
    step_format
    step_build
    step_test
    step_export
    echo "✅ Done."
    ;;
  -h | --help | help) sed -n '2,10p' "$0" ;;
  *)
    echo "Unknown step: $step" >&2
    sed -n '2,10p' "$0" >&2
    exit 2
    ;;
esac
