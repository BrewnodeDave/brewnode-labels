const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');

require('dotenv').config({ path: path.join(__dirname, '.env') });

const port = Number(process.env.PORT) || 3001;
const host = process.env.HOST || '127.0.0.1';
const buildDirectory = path.join(__dirname, 'build');
const maximumRequestSize = 10 * 1024;
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(payload));
}

function sanitizeUpstreamError(message, credentials) {
  let safeMessage = message;
  for (const credential of credentials) {
    if (credential) safeMessage = safeMessage.replaceAll(credential, '[redacted]');
  }
  return safeMessage
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

function getConfig(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    sendJson(response, 405, { error: 'Use GET to check server configuration.' });
    return;
  }

  sendJson(response, 200, {
    credentialsConfigured: Boolean(
      process.env.BREWFATHER_USER_ID?.trim() && process.env.BREWFATHER_API_KEY?.trim(),
    ),
  });
}

async function readJsonBody(request) {
  const contentLength = Number(request.headers['content-length'] || 0);
  if (contentLength > maximumRequestSize) {
    const error = new Error('Request body is too large.');
    error.statusCode = 413;
    throw error;
  }

  const chunks = [];
  let totalSize = 0;
  for await (const chunk of request) {
    totalSize += chunk.length;
    if (totalSize > maximumRequestSize) {
      const error = new Error('Request body is too large.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Provide valid JSON with your Brewfather User ID and API key.');
    error.statusCode = 400;
    throw error;
  }
}

async function getBatches(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    sendJson(response, 405, { error: 'Use POST to request completed batches.' });
    return;
  }

  try {
    const body = await readJsonBody(request);
    const requestUserId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    const requestApiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
    const hasRequestCredentials = requestUserId && requestApiKey;
    const userId = hasRequestCredentials
      ? requestUserId
      : process.env.BREWFATHER_USER_ID?.trim() || '';
    const apiKey = hasRequestCredentials
      ? requestApiKey
      : process.env.BREWFATHER_API_KEY?.trim() || '';

    if (!userId || !apiKey) {
      sendJson(response, 400, { error: 'Enter your Brewfather User ID and API key.' });
      return;
    }

    const authorization = Buffer.from(`${userId}:${apiKey}`).toString('base64');
    const upstream = await fetch(
      'https://api.brewfather.app/v2/batches?complete=true&status=Completed&limit=50&order_by=_id&order_by_direction=desc',
      {
        headers: { Authorization: `Basic ${authorization}` },
        signal: AbortSignal.timeout(20000),
      },
    );

    if (!upstream.ok) {
      if (upstream.status === 400) {
        const detail = sanitizeUpstreamError(await upstream.text(), [userId, apiKey]);
        sendJson(response, 400, {
          error: detail
            ? `Brewfather rejected the batch request: ${detail}`
            : 'Brewfather rejected the batch request (HTTP 400).',
        });
        return;
      }

      const messages = {
        401: 'Brewfather rejected these credentials. Check your User ID and API key.',
        403: 'Your API key needs the batches.read permission.',
        429: 'Brewfather rate limit reached. Wait a little, then try again.',
      };
      sendJson(
        response,
        upstream.status === 401 || upstream.status === 403 || upstream.status === 429
          ? upstream.status
          : 502,
        {
          error:
            messages[upstream.status] ||
            `Brewfather could not return your batches (HTTP ${upstream.status}). Try again.`,
        },
      );
      return;
    }

    const batches = await upstream.json();
    if (!Array.isArray(batches)) {
      sendJson(response, 502, { error: 'Brewfather returned an unexpected batch list.' });
      return;
    }

    sendJson(response, 200, { batches });
  } catch (error) {
    if (response.headersSent) return;

    if (error.statusCode) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }

    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      sendJson(response, 504, { error: 'Brewfather took too long to respond. Try again.' });
      return;
    }

    sendJson(response, 502, { error: 'Could not reach Brewfather. Check your connection and try again.' });
  }
}

async function serveStatic(request, response, pathname) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    response.end();
    return;
  }

  let filePath;
  try {
    const decodedPath = decodeURIComponent(pathname);
    filePath = path.resolve(buildDirectory, `.${decodedPath}`);
  } catch {
    response.writeHead(400);
    response.end();
    return;
  }

  if (filePath !== buildDirectory && !filePath.startsWith(`${buildDirectory}${path.sep}`)) {
    response.writeHead(403);
    response.end();
    return;
  }

  let file;
  try {
    file = await fs.readFile(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'EISDIR') {
      response.writeHead(500);
      response.end();
      return;
    }

    try {
      filePath = path.join(buildDirectory, 'index.html');
      file = await fs.readFile(filePath);
    } catch {
      sendJson(response, 503, { error: 'Build the app first by running npm run build.' });
      return;
    }
  }

  response.writeHead(200, {
    'Cache-Control': path.extname(filePath) ? 'public, max-age=3600' : 'no-cache',
    'Content-Length': file.length,
    'Content-Type': contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(request.method === 'HEAD' ? undefined : file);
}

const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;

  if (pathname === '/api/config') {
    getConfig(request, response);
    return;
  }

  if (pathname === '/api/batches') {
    getBatches(request, response);
    return;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(response, 404, { error: 'API route not found.' });
    return;
  }

  serveStatic(request, response, pathname);
});

server.listen(port, host, () => {
  console.log(`Brewnode Labels API and production server listening on http://${host}:${port}`);
});
