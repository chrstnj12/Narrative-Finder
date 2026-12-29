// START APP
// Runs Narrative Finder on this computer. Start it with: npm start

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { answerCook, prepareKeyFile, readLastResults } from './cook.js';
import { readFormula, saveFormula } from './formula-saving.js';

const PORT = Number(process.env.PORT) || 4000;

const FILE_TYPES = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
};

const server = createServer(async (request, response) => {
  // Only this app's own page may talk to it, never another website
  const from = request.headers.origin;
  const isLocal = /^(localhost|127\.0\.0\.1):\d+$/.test(request.headers.host ?? '');
  if (!isLocal || (from && from !== `http://${request.headers.host}`)) {
    response.writeHead(403).end('Not allowed');
    return;
  }

  const address = request.url.split('?')[0];
  if (address === '/saved-formula') {
    await answerFormula(request, response);
    return;
  }
  if (address === '/cook' && request.method === 'POST') {
    await answerCook(response);
    return;
  }
  if (address === '/last-results') {
    const results = await readLastResults().catch(() => null);
    response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(results));
    return;
  }

  const fileName = address === '/' ? 'home-page.html' : address.slice(1);

  // Only plain file names inside the "app" folder (and its 3D engine folder) can be opened.
  const allowed = fileName.match(/^(?:3d-engine-do-not-edit\/)?[a-z0-9-]+(?:\.(?:module|core))?\.(html|css|js)$/);

  try {
    if (!allowed) throw new Error('Not allowed');
    const content = await readFile(new URL(`./app/${fileName}`, import.meta.url));
    response.writeHead(200, { 'content-type': FILE_TYPES[allowed[1]], 'cache-control': 'no-cache' });
    response.end(content);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('Page not found');
  }
});

// Sends the saved formula to the page, or saves a new one
async function answerFormula(request, response) {
  try {
    if (request.method === 'PUT') {
      await saveFormula(request);
      response.writeHead(204).end();
    } else {
      const formula = JSON.stringify(await readFormula());
      response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(formula);
    }
  } catch (error) {
    console.error('Formula problem:', error.message);
    response.writeHead(500, { 'content-type': 'text/plain' }).end('The formula could not be read or saved');
  }
}

server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(`Port ${PORT} is busy. Narrative Finder may already be open at http://localhost:${PORT}`);
  process.exit(1);
});

await prepareKeyFile();
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Narrative Finder is ready: http://localhost:${PORT}`);
});
