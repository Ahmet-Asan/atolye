#!/usr/bin/env bash
set -euo pipefail

build_dir="$1"
output="$2"
title="$3"
package="$ATOLYE_ARCH_PACKAGE"
version="$ATOLYE_ARCH_VERSION"
desktop_id="$ATOLYE_ARCH_ID"
stage="$build_dir/debian"

install -dm755 "$stage/DEBIAN" "$stage/opt/$package" "$stage/usr/bin"
cp -a "$ATOLYE_ARCH_APPDIR"/. "$stage/opt/$package/"
sed "s|@PROGRAM@|/opt/$package/$package|" desktop/arch/launch.sh > "$stage/usr/bin/$package"
chmod 755 "$stage/usr/bin/$package"

install -Dm644 "$build_dir/$desktop_id.desktop" "$stage/usr/share/applications/$desktop_id.desktop"
if [[ -n "$ATOLYE_ARCH_ICON" ]]; then
  install -Dm644 "$ATOLYE_ARCH_ICON" "$stage/usr/share/icons/hicolor/256x256/apps/$desktop_id.png"
fi
install -Dm644 "$ATOLYE_ARCH_LICENSE" "$stage/usr/share/doc/$package/copyright"

cat > "$stage/DEBIAN/control" <<CONTROL
Package: $package
Version: $version
Architecture: amd64
Section: devel
Priority: optional
Maintainer: Ahmet Asan <Ahmet-Asan@users.noreply.github.com>
Installed-Size: $(du -sk "$stage" | cut -f 1)
Homepage: https://github.com/Ahmet-Asan/atolye
Depends: libasound2t64 | libasound2, libatk1.0-0t64 | libatk1.0-0, libatk-bridge2.0-0t64 | libatk-bridge2.0-0, libc6 (>= 2.34), libcairo2, libcups2t64 | libcups2, libdbus-1-3, libdrm2, libexpat1, libgbm1, libglib2.0-0t64 | libglib2.0-0, libgtk-3-0t64 | libgtk-3-0, libnspr4, libnss3, libpango-1.0-0, libx11-6, libxcb1, libxcomposite1, libxdamage1, libxext6, libxfixes3, libxkbcommon0, libxrandr2, hicolor-icon-theme
Recommends: git, xwayland
Description: $title - yerel yapay zekâ geliştirme atölyesi
 Flutter depolarında plan onayı, değişiklik incelemesi ve test raporu için
 görsel bir masaüstü uygulaması.
CONTROL

dpkg-deb --root-owner-group --build -Zzstd "$stage" "$output/${package}_${version}_amd64.deb"
