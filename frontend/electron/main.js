// electron/main.js
const { app, BrowserWindow, shell, utilityProcess } = require('electron');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');

const APP_NAME = 'Ludera';
const isDev = !app.isPackaged;
const NEXT_DEV_URL = 'http://localhost:3000';

app.setName(APP_NAME);

let mainWindow;
let serverProcess;
// Memoized so a second createWindow() (macOS dock reopen after the window is
// closed) reuses the already-running server instead of forking another one.
let serverUrlPromise;

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function waitForServer(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      http
        .get(url, (res) => {
          res.resume();
          resolve();
        })
        .on('error', () => {
          if (Date.now() > deadline) reject(new Error('Next server did not start'));
          else setTimeout(attempt, 250);
        });
    };
    attempt();
  });
}

// Packaged app: run the Next standalone server (bundled in resources/next)
// on a free localhost port and point the window at it. Only ever forked
// once per app launch - callers should go through getServerUrl().
async function startNextServer() {
  const port = await getFreePort();
  const serverDir = path.join(process.resourcesPath, 'next');
  serverProcess = utilityProcess.fork(path.join(serverDir, 'server.js'), [], {
    cwd: serverDir,
    env: { ...process.env, PORT: String(port), HOSTNAME: '127.0.0.1', NODE_ENV: 'production' },
  });
  const url = `http://127.0.0.1:${port}`;
  await waitForServer(url);
  return url;
}

function getServerUrl() {
  if (!serverUrlPromise) {
    serverUrlPromise = startNextServer().catch((err) => {
      // Let the next createWindow() try again instead of being stuck on a
      // rejected promise forever.
      serverUrlPromise = undefined;
      throw err;
    });
  }
  return serverUrlPromise;
}

const errorPage = (message) =>
  'data:text/html;charset=utf-8,' +
  encodeURIComponent(
    `<body style="background:#0a0a0f;color:#eee;font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0">
      <div style="text-align:center"><h1>Ludera couldn't start</h1><p>${message}</p></div></body>`
  );

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    backgroundColor: '#0a0a0f',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Open external links (window.open / target="_blank") in the user's
  // browser, not inside the app window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Same for a plain in-page navigation (an <a href> click, not just a new
  // window/tab) to anything outside the app's own server - otherwise it
  // navigates the Ludera window itself away to the external site.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const target = new URL(url);
    const current = new URL(mainWindow.webContents.getURL());
    if (target.origin !== current.origin) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  try {
    const url = isDev ? NEXT_DEV_URL : await getServerUrl();
    await mainWindow.loadURL(url);
  } catch (err) {
    await mainWindow.loadURL(errorPage(String(err.message || err)));
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (serverProcess) serverProcess.kill();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
