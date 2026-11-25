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

// pnpm keeps each package in .pnpm/<name@version>/node_modules/<name>, next to
// its dependencies, and links it into node_modules/. Node finds those
// dependencies by following the link to its real path. Copying with
// `dereference` turns node_modules/next into a plain folder, so that lookup
// breaks (the bundled server crashed with "Cannot find module styled-jsx").
// Flatten the copied tree the way npm lays it out instead: every package
// directly under node_modules/, and no .pnpm/.
function hoistPnpmPackages(nodeModules) {
  const store = path.join(nodeModules, '.pnpm');
  if (!fs.existsSync(store)) return;

  const found = new Map(); // package name -> { dir, version }
  for (const entry of fs.readdirSync(store)) {
    const nm = path.join(store, entry, 'node_modules');
    if (!fs.existsSync(nm)) continue;
    for (const top of fs.readdirSync(nm)) {
      const names = top.startsWith('@')
        ? fs.readdirSync(path.join(nm, top)).map((s) => `${top}/${s}`)
        : [top];
      for (const name of names) {
        const dir = path.join(nm, name);
        const pkgJson = path.join(dir, 'package.json');
        if (!fs.existsSync(pkgJson)) continue;
        const { version } = JSON.parse(fs.readFileSync(pkgJson, 'utf8'));
        const seen = found.get(name);
        if (seen && seen.version !== version) {
          // A flat layout can only hold one version of each package.
          throw new Error(
            `Desktop bundle needs two versions of ${name} (${seen.version} and ${version}); ` +
              'flattening would break one of them. See scripts/prepare-desktop.js.'
          );
        }
        if (!seen) found.set(name, { dir, version });
      }
    }
  }

  for (const [name, { dir }] of found) {
    const dest = path.join(nodeModules, name);
    if (fs.existsSync(dest)) continue; // already a top-level copy
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.renameSync(dir, dest);
  }
  fs.rmSync(store, { recursive: true, force: true });
}

fs.rmSync(out, { recursive: true, force: true });
// dereference: pnpm's node_modules are symlinks; the packaged app needs real files.
fs.cpSync(standalone, out, { recursive: true, dereference: true, filter: shouldCopy });
hoistPnpmPackages(path.join(out, 'node_modules'));
fs.cpSync(path.join(root, '.next', 'static'), path.join(out, '.next', 'static'), { recursive: true });
if (fs.existsSync(path.join(root, 'public'))) {
  fs.cpSync(path.join(root, 'public'), path.join(out, 'public'), { recursive: true });
}
console.log('Desktop server assembled at', out);
