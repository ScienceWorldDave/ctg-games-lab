#!/bin/sh
# Called from the checkout root by Update Pelagia Audio.cmd.
# Stage beside the existing installation so the launch path stays unchanged.
set -eu
fail() { printf '%s\n' "$*" >&2; exit 1; }
[ "$#" = 1 ] && [ -n "$1" ] || fail "Supply the deployment folder."
case "$1" in
  *\\*) dest=$(printf '%s' "$1" | tr '\\' /) ;;
  *) dest=$1 ;;
esac
dest=${dest%/}
case "$dest" in ''|/|?:|.|..|*/.|*/..) fail "Choose an application folder.";; esac
cd "$(git rev-parse --show-toplevel)"
root=$(pwd -P)
mkdir -p "$(dirname "$dest")"
parent=$(cd "$(dirname "$dest")" && pwd -P)
dest="$parent/$(basename "$dest")"
case "$dest/" in "$root/"*) fail "Choose a destination outside the checkout.";; esac
[ ! -L "$dest" ] && [ ! -e "$dest/.git" ] || fail "Refusing a symlink or checkout."
if [ -e "$dest" ]; then
  [ -d "$dest" ] || fail "Expected an installation directory."
  if [ -n "$(ls -A "$dest")" ]; then
    [ -f "$dest/Pelagia-Audio.exe" ] && [ -f "$dest/audio/pad.mp3" ] &&
      [ -f "$dest/audio/drop.wav" ] || fail "Unrecognized folder. Choose the existing Pelagia Audio installation."
  fi
fi

rev=$(git rev-parse --short HEAD)
src=pelagia-audio
git diff --quiet HEAD -- "$src" || fail "Player files differ from the checked-out revision."
stage=$(mktemp -d "$parent/.pelagia-stage.XXXXXX")
trap 'rm -rf -- "$stage"' EXIT
mkdir "$stage/audio"
# Copy tracked runtime files only. Settings are in the signed-in user's Local AppData.
git ls-files -- "$src/audio/*" > "$stage/list"
[ "$(wc -l < "$stage/list")" -eq 24 ] || fail "Expected the 24 recorded assets."
printf '%s\n' "$src/Pelagia-Audio.exe" "$src/arrangement.csv" "$src/README.md" >> "$stage/list"
file_hash() { git hash-object --no-filters -- "$1"; }
same=true
while IFS= read -r file; do
  name=${file#pelagia-audio/}
  [ -f "$file" ] && [ -s "$file" ] || fail "Missing $file"
  cp "$file" "$stage/$name"
  hash=$(file_hash "$file")
  [ "$(file_hash "$stage/$name")" = "$hash" ] || fail "Failed to verify $name"
  if [ ! -f "$dest/$name" ] || [ "$(file_hash "$dest/$name")" != "$hash" ]; then same=false; fi
done < "$stage/list"
rm "$stage/list"
if [ "$same" = true ]; then
  echo "Player already matches $rev at $dest"
  exit 0
fi

backup=
if [ -e "$dest" ]; then
  backup="$dest.previous-$(date +%Y%m%d-%H%M%S)"
  [ ! -e "$backup" ] || fail "Backup already exists. Retry in a moment."
  mv "$dest" "$backup" || fail "Cannot move the old installation. Close the player first."
fi
if ! mv "$stage" "$dest"; then
  if [ -n "$backup" ]; then mv "$backup" "$dest"; fi
  fail "Could not install the staged player."
fi
trap - EXIT
echo "Installed $rev at $dest"
if [ -n "$backup" ]; then echo "Previous folder saved at $backup"; fi
