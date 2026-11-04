// Runs before `next build` in build:desktop. NEXT_PUBLIC_API_URL is inlined
// at build time, so an installer built without it talks to localhost:8000 and
// shows an empty shell on anyone else's machine. Fail early instead.
const url = process.env.NEXT_PUBLIC_API_URL;

if (!url) {
  if (process.env.LUDERA_ALLOW_LOCAL_API === '1') {
    console.warn('NEXT_PUBLIC_API_URL not set - desktop build will use http://localhost:8000.');
    process.exit(0);
  }
  console.error(
    'NEXT_PUBLIC_API_URL is not set. Build the demo installer with\n' +
      '  NEXT_PUBLIC_API_URL=https://<demo-backend-url> pnpm run dist:mac\n' +
      'or set LUDERA_ALLOW_LOCAL_API=1 for a build that targets a local backend.'
  );
  process.exit(1);
}

try {
  new URL(url);
} catch {
  console.error(`NEXT_PUBLIC_API_URL is not a valid URL: ${url}`);
  process.exit(1);
}
console.log(`Desktop build will call the API at ${url}`);
