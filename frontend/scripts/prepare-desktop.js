// Assembles .desktop-server/ = Next standalone server + static assets + public,
// which electron-builder ships as resources/next inside the app.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const out = path.join(root, '.desktop-server');
const standalone = path.join(root, '.next', 'standalone');

if (!fs.existsSync(path.join(standalone, 'server.js'))) {
  throw new Error('Missing .next/standalone/server.js - run `next build` first (output: "standalone").');
}

// sharp is only loaded for next/image optimization, which the app does not use.
// Its @img packages are native binaries for the build machine's OS, so a
// Windows installer built on a Mac would ship macOS files. Leave them out.
// Re-include them (and build on each OS) if the app starts using next/image.
const NATIVE_IMAGE_PACKAGES = /node_modules[\\/](\.pnpm[\\/](sharp@|@img\+)|sharp$|@img$)/;

function shouldCopy(src) {
  if (NATIVE_IMAGE_PACKAGES.test(src)) return false;
  try {
    // Follows symlinks. A pnpm link to an optional package that was never
    // installed (e.g. @img/sharp-wasm32) has no target; skip it.
    fs.statSync(src);
    return true;
  } catch {
    return false;
  }
}

fs.rmSync(out, { recursive: true, force: true });
// dereference: pnpm's node_modules are symlinks; the packaged app needs real files.
fs.cpSync(standalone, out, { recursive: true, dereference: true, filter: shouldCopy });
fs.cpSync(path.join(root, '.next', 'static'), path.join(out, '.next', 'static'), { recursive: true });
if (fs.existsSync(path.join(root, 'public'))) {
  fs.cpSync(path.join(root, 'public'), path.join(out, 'public'), { recursive: true });
}
console.log('Desktop server assembled at', out);
