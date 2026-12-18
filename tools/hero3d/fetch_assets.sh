#!/bin/sh
# Downloads the free (CC0) Quaternius packs the hero sprites are built from
# into $1 (default /tmp/q/x): Universal Base Characters (itch.io),
# Universal Animation Library 1 and 2 (OpenGameArt).
set -e
D=${1:-/tmp/q/x}; T=$(mktemp -d); mkdir -p "$D"
G=https://quaternius.itch.io/universal-base-characters
curl -s -c $T/jar -b $T/jar $G -o $T/g.html
CSRF=$(grep -oE 'name="csrf_token" value="[^"]+"' $T/g.html | head -1 | sed 's/.*value="//;s/"$//')
URL=$(curl -s -c $T/jar -b $T/jar -X POST "$G/file/15861669?source=view_game&as_props=1&after_download_lightbox=true" \
  -H "X-Requested-With: XMLHttpRequest" -H "Referer: $G" --data-urlencode "csrf_token=$CSRF" | python3 -c "import sys,json;print(json.load(sys.stdin)['url'])")
curl -sL "$URL" -o $T/ubc.zip
curl -sL https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip -o $T/ual.zip
curl -sL https://opengameart.org/sites/default/files/universal_animation_library_2standard.zip -o $T/ual2.zip
for z in ubc ual ual2; do unzip -qo $T/$z.zip -d "$D"; done
echo "unpacked into $D"
