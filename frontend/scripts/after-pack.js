// electron-builder never copies node_modules via extraResources, so copy the
// Next standalone server (which needs its node_modules) into resources/next by hand.
const fs = require('node:fs');
const path = require('node:path');

exports.default = async function afterPack(context) {
  const src = path.join(context.packager.projectDir, '.desktop-server');
  const resources =
    context.electronPlatformName === 'darwin'
      ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
      : path.join(context.appOutDir, 'resources');
  fs.cpSync(src, path.join(resources, 'next'), { recursive: true });
};
