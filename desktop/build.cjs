const { resolve } = require('node:path');

const { existsSync, readFileSync } = require('node:fs');
const profile = process.env.ATOLYE_DESKTOP_PROFILE;
const config = profile ? JSON.parse(readFileSync(resolve(profile, 'profile.json'), 'utf8')) : {};
const product = config.desktopName || 'Atolye';
const icon = profile && resolve(profile, 'assets', 'desktop.png');
module.exports = {
  artifactName: product.replaceAll(' ', '-') + '-${version}-${arch}.${ext}',
  appId: config.desktopId || 'dev.atolye.workshop',
  productName: product,
  asar: true,
  asarUnpack: ['example/**/*'],
  npmRebuild: false,
  directories: { output: process.env.ATOLYE_DESKTOP_OUTPUT || 'release' },
  files: ['desktop/main.mjs', 'desktop/preload.cjs', 'server/**/*', 'scripts/example.mjs', 'example/**/*', 'dist/**/*', 'package.json', '!node_modules/**/*'],
  extraResources: profile ? [
    { from: resolve(profile), to: 'profile', filter: ['profile.json', 'assets/**/*'] },
  ] : [],
  linux: { target: ['AppImage'], category: 'Development', executableName: product.toLowerCase().replaceAll(' ', '-'), icon: icon && existsSync(icon) ? icon : undefined },
  win: { target: ['portable'], signAndEditExecutable: false },
};
