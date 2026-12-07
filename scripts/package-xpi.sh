#!/usr/bin/env bash
# Build package/mail-desk.xpi from src/ and refuse to ship a broken one.
# (A 0-byte manifest once shipped and Thunderbird rejected it as "corrupt".)
set -euo pipefail
cd "$(dirname "$0")/.."

python3 - <<'EOF'
import json, sys
m = json.load(open("src/manifest.json"))
for key in ("manifest_version", "name", "version", "background", "permissions"):
    if key not in m:
        sys.exit(f"manifest.json missing {key}")
print(f"manifest ok: {m['name']} {m['version']}")
EOF

for f in src/background.js src/desk/desk.js src/setup/setup.js; do
  bun build "$f" --target browser --outdir "${TMPDIR:-/tmp}/mail-desk-parse" >/dev/null
done
echo "parse ok"

# Stamp the version into the stylesheet URL so an updated add-on never shows a cached desk.css.
VER=$(python3 -c "import json; print(json.load(open('src/manifest.json'))['version'])")
sed -i '' -E "s/(desk|setup)\.css\?v=[^\"]*/\1.css?v=$VER/" src/desk/desk.html src/setup/setup.html

mkdir -p package
rm -f package/mail-desk.xpi
(cd src && zip -qr -X ../package/mail-desk.xpi . -x '.*' -x '*/.*')

# Read the manifest back out of the archive: this is what Thunderbird will see.
unzip -p package/mail-desk.xpi manifest.json | python3 -c "import json,sys; print('xpi manifest version', json.load(sys.stdin)['version'])"
ls -l package/mail-desk.xpi | awk '{print "xpi", $5, "bytes"}'
