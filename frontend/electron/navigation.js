// electron/navigation.js
// Decides which URLs stay in the Ludera window and which go to the system
// browser. Kept free of Electron imports so Vitest can cover it.

// Schemes we are willing to hand to the OS. Anything else (file:, javascript:,
// custom app protocols) is dropped rather than opened.
const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

function parse(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

// True when `url` is a route on the app's own server (same origin as the page
// currently shown), so it should load inside the window.
function isInAppUrl(url, appUrl) {
  const target = parse(url);
  const app = parse(appUrl);
  if (!target || !app || app.origin === 'null') return false;
  return target.origin === app.origin;
}

function canOpenExternally(url) {
  const target = parse(url);
  return Boolean(target && EXTERNAL_PROTOCOLS.has(target.protocol));
}

module.exports = { isInAppUrl, canOpenExternally };
