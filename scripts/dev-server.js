const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const outputPath = path.join(root, 'assets', 'styles.css');
const host = '127.0.0.1';
const port = 8000;
const clients = new Set();
const liveReloadClient = `(() => {
  const events = new EventSource('/__dev/events');
  events.addEventListener('reload', () => window.location.reload());
})();
`;
const mimeTypes = {
  '.avif': 'image/avif',
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.otf': 'font/otf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function send(response, status, body, headers = {}) {
  response.writeHead(status, { 'Cache-Control': 'no-cache', ...headers });
  response.end(body);
}

function reloadClients() {
  const message = `event: reload\ndata: ${JSON.stringify({ time: Date.now() })}\n\n`;
  for (const client of clients) client.write(message);
}

async function serveFile(request, response, pathname) {
  const filePath = path.resolve(root, `.${pathname}`);
  if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
    send(response, 403, 'Forbidden');
    return;
  }

  try {
    const resolvedPath = pathname === '/' ? path.join(root, 'index.html') : filePath;
    const stat = await fs.promises.stat(resolvedPath);
    if (!stat.isFile()) {
      send(response, 404, 'Not found');
      return;
    }

    const contentType = mimeTypes[path.extname(resolvedPath).toLowerCase()] || 'application/octet-stream';
    const headers = { 'Cache-Control': 'no-cache', 'Content-Type': contentType };
    if (path.extname(resolvedPath).toLowerCase() === '.html') {
      let html = await fs.promises.readFile(resolvedPath, 'utf8');
      const clientTag = '    <script src="/__dev/client.js"></script>\n';
      html = html.includes('</body>') ? html.replace('</body>', `${clientTag}  </body>`) : `${html}\n${clientTag}`;
      headers['Content-Length'] = Buffer.byteLength(html);
      response.writeHead(200, headers);
      response.end(request.method === 'HEAD' ? undefined : html);
      return;
    }

    headers['Content-Length'] = stat.size;
    response.writeHead(200, headers);
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    const stream = fs.createReadStream(resolvedPath);
    stream.on('error', () => response.destroy());
    stream.pipe(response);
  } catch (error) {
    send(response, error.code === 'ENOENT' ? 404 : 500, error.code === 'ENOENT' ? 'Not found' : 'Server error');
  }
}

const server = http.createServer((request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    send(response, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, `http://${host}:${port}`).pathname);
  } catch {
    send(response, 400, 'Bad request');
    return;
  }

  if (pathname === '/__dev/events') {
    if (request.method === 'HEAD') {
      send(response, 200, undefined, { 'Content-Type': 'text/event-stream' });
      return;
    }
    response.writeHead(200, {
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Content-Type': 'text/event-stream',
      'X-Accel-Buffering': 'no',
    });
    response.write(': connected\n\n');
    clients.add(response);
    request.on('close', () => clients.delete(response));
    return;
  }

  if (pathname === '/__dev/client.js') {
    send(response, 200, request.method === 'HEAD' ? undefined : liveReloadClient, {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Content-Length': Buffer.byteLength(liveReloadClient),
    });
    return;
  }

  serveFile(request, response, pathname);
});

const heartbeat = setInterval(() => {
  for (const client of clients) client.write(': heartbeat\n\n');
}, 15000);

let reloadTimer;
let lastCssSignature;
try {
  lastCssSignature = createHash('sha256').update(fs.readFileSync(outputPath)).digest('hex');
} catch {
  // Tailwind will create the output on its first successful build.
}
const watcher = fs.watch(path.dirname(outputPath), (eventType, filename) => {
  if (filename && filename.toString() !== path.basename(outputPath)) return;
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(async () => {
    try {
      const css = await fs.promises.readFile(outputPath);
      const signature = createHash('sha256').update(css).digest('hex');
      if (signature === lastCssSignature) return;
      lastCssSignature = signature;
      console.log(`[dev] ${path.relative(root, outputPath)} updated; reloading ${clients.size} page(s)`);
      reloadClients();
    } catch {
      // A later file event will retry if the output is temporarily unavailable.
    }
  }, 200);
});

const cliPackage = require.resolve('@tailwindcss/cli/package.json');
const cliPath = path.join(path.dirname(cliPackage), 'dist', 'index.mjs');
let tailwind;
let shuttingDown = false;

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(reloadTimer);
  clearInterval(heartbeat);
  watcher.close();
  for (const client of clients) client.end();
  clients.clear();
  if (tailwind && tailwind.exitCode === null && tailwind.signalCode === null) tailwind.kill();
  const forceExit = setTimeout(() => process.exit(exitCode), 1000);
  forceExit.unref();
  server.close(() => process.exit(exitCode));
}

server.on('error', error => {
  console.error(`[dev] Server error: ${error.message}`);
  shutdown(1);
});
server.listen(port, host, () => {
  console.log(`[dev] Serving http://${host}:${port}/`);
  tailwind = spawn(process.execPath, [
    cliPath,
    '-i', './src/input.css',
    '-o', './assets/styles.css',
    '--watch=always',
  ], { cwd: root, stdio: 'inherit', windowsHide: true });
  tailwind.on('error', error => {
    console.error(`[dev] Could not start Tailwind: ${error.message}`);
    shutdown(1);
  });
  tailwind.on('exit', code => {
    if (!shuttingDown) {
      console.error('[dev] Tailwind watcher stopped');
      shutdown(code || 1);
    }
  });
});

process.on('SIGINT', () => shutdown());
process.on('SIGTERM', () => shutdown());
