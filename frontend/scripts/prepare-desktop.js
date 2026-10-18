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

fs.rmSync(out, { recursive: true, force: true });
// dereference: pnpm's node_modules are symlinks; the packaged app needs real files.
fs.cpSync(standalone, out, { recursive: true, dereference: true });
fs.cpSync(path.join(root, '.next', 'static'), path.join(out, '.next', 'static'), { recursive: true });
if (fs.existsSync(path.join(root, 'public'))) {
  fs.cpSync(path.join(root, 'public'), path.join(out, 'public'), { recursive: true });
}
console.log('Desktop server assembled at', out);
