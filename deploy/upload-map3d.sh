#!/usr/bin/env bash
# Puts the files of the 3D map on the server. They aren't in git, so an update of the site leaves
# them as they are. Run in Git Bash, after `npm run map3d -- path/to/map.glb`:
#
#   SERVER=ubuntu@SERVER_IP KEY=~/.ssh/your.key deploy/upload-map3d.sh
set -euo pipefail
cd "$(dirname "$0")/.."

server="${SERVER:?Set SERVER, such as SERVER=ubuntu@203.0.113.5}"
ssh_options=(-o BatchMode=yes -o ServerAliveInterval=30)
if [ -n "${KEY:-}" ]; then ssh_options+=(-i "$KEY"); fi
folder="${1:-map3d}"
[ -f "$folder/manifest.json" ] || {
  echo "No map in $folder. Make it with: npm run map3d -- path/to/map.glb" >&2
  exit 1
}

# The old map stays in place until the new one is there in full.
tar -c -C "$folder" . | ssh "${ssh_options[@]}" "$server" "set -euo pipefail
  mkdir -p ~/mozg/map3d && cd ~/mozg/map3d
  rm -rf .new && mkdir .new && tar -x -C .new
  test -s .new/manifest.json
  find . -maxdepth 1 -type f -delete
  mv .new/* . && rmdir .new
  chmod -R a+rX .
  du -sh ."
echo "The map is on the server."
