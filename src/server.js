import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { cook } from './cook.js';
import { loadFormula, saveFormula } from './formula.js';

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};
const LOCAL_HOST = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
const MAX_BODY = 200_000;

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > MAX_BODY) throw new Error('Request is too big');
  }
  return JSON.parse(body);
}

export function createApp(cookOptions = {}) {
  let cooking = false;

  return createServer(async (req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    // A cook can spend API credits, so other websites open in the browser must not reach this server.
    const origin = req.headers.origin;
    if (!LOCAL_HOST.test(req.headers.host ?? '') || (origin && origin !== `http://${req.headers.host}`)) {
      return json(403, { error: 'This app only answers its own page on this computer' });
    }

    const { pathname } = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'GET' && Object.hasOwn(FILES, pathname)) {
        const [file, type] = FILES[pathname];
        const content = await readFile(new URL(`../public/${file}`, import.meta.url));
        res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
        return res.end(content);
      }
      if (pathname === '/api/formula' && req.method === 'GET') return json(200, await loadFormula());
      if (pathname === '/api/formula' && req.method === 'PUT') {
        try {
          return json(200, await saveFormula(await readJson(req)));
        } catch (err) {
          return json(400, { error: err.message });
        }
      }
      if (pathname === '/api/cook' && req.method === 'POST') {
        if (cooking) return json(409, { error: 'Already cooking. Wait for it to finish.' });
        cooking = true;
        try {
          const formula = await loadFormula();
          // One JSON object per line, so the page can show progress live.
          res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
          const send = (event) => res.write(JSON.stringify(event) + '\n');
          try {
            send({ type: 'done', ...(await cook({ ...cookOptions, formula, onEvent: send })) });
          } catch (err) {
            console.error(err);
            send({ type: 'failed', error: err.message });
          }
          return res.end();
        } finally {
          cooking = false;
        }
      }
      json(404, { error: 'Not found' });
    } catch (err) {
      console.error(err);
      if (!res.headersSent) json(500, { error: err.message });
      else res.end();
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, '127.0.0.1', () => console.log(`Narrative Finder is ready: http://localhost:${port}`));
}
