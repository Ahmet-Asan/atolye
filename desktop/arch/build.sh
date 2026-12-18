#!/usr/bin/env bash
set -euo pipefail
app_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$app_root"

format="${1:-arch}"
case "$format" in arch|deb|both) ;; *) exit 2 ;; esac

output="$(realpath -m -- "${ATOLYE_DESKTOP_OUTPUT:-release}")"
mkdir -p -- "$output"
build_dir="$(mktemp -d "$output/.linux-build-XXXXXX")"
trap 'rm -rf -- "$build_dir"' EXIT

export ATOLYE_ARCH_VERSION
ATOLYE_ARCH_VERSION="$(node -p 'require("./package.json").version')"
if [[ -n "${ATOLYE_DESKTOP_PROFILE:-}" ]]; then
  mapfile -t spec < <(node -e '
    const p=JSON.parse(require("fs").readFileSync(require("path").resolve(process.env.ATOLYE_DESKTOP_PROFILE,"profile.json")));
    console.log(p.desktopName || "Atolye");
    console.log(p.desktopId || "dev.atolye.workshop");
  ')
  title="${spec[0]}"
  desktop_id="${spec[1]}"
  icon="$(realpath -m -- "$ATOLYE_DESKTOP_PROFILE/assets/desktop.png")"
else
  title='Atolye'
  desktop_id='dev.atolye.workshop'
  icon=''
fi
pkgname="${title,,}"
pkgname="${pkgname// /-}"
[[ "$title" =~ ^[a-zA-Z0-9\ -]+$ && "$desktop_id" =~ ^[a-zA-Z0-9.-]+$ ]]
if [[ ! -f "$icon" ]]; then icon=''; fi

npm run build
ATOLYE_DESKTOP_OUTPUT="$build_dir" npx --no-install electron-builder --config desktop/build.cjs --linux dir --x64

export ATOLYE_ARCH_APPDIR="$build_dir/linux-unpacked"
export ATOLYE_ARCH_PACKAGE="$pkgname"
export ATOLYE_ARCH_ID="$desktop_id"
export ATOLYE_ARCH_ICON="$icon"
export ATOLYE_ARCH_LICENSE="$app_root/LICENSE"
export PKGDEST="$output"
entry_icon="${desktop_id}"
if [[ -z "$icon" ]]; then entry_icon='applications-development'; fi
cat > "$build_dir/$desktop_id.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=$title
Name[tr]=${title/Atolye/Atölye}
Comment=Yerel yapay zekâ geliştirme atölyesi
Exec=/usr/bin/$pkgname
TryExec=/usr/bin/$pkgname
Icon=$entry_icon
Terminal=false
Categories=Development;
StartupNotify=true
StartupWMClass=$desktop_id
DESKTOP
if command -v desktop-file-validate >/dev/null; then
  desktop-file-validate "$build_dir/$desktop_id.desktop"
fi
if [[ "$format" != arch ]]; then
  bash desktop/deb.sh "$build_dir" "$output" "$title"
fi
if [[ "$format" == deb ]]; then exit 0; fi

cp -- desktop/arch/{PKGBUILD,launch.sh} "$build_dir/"
cd "$build_dir"
makepkg --clean --cleanbuild --force --noconfirm
