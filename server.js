'use strict';

const http = require('http');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const WHOOP_CLIENT_SECRET = process.env.WHOOP_CLIENT_SECRET || '';
const ROUTINE_WEBHOOK_URL = process.env.ROUTINE_WEBHOOK_URL || '';
const ROUTINE_WEBHOOK_SECRET = process.env.ROUTINE_WEBHOOK_SECRET || '';

function timingSafeEqualString(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// WHOOP: base64(HMAC-SHA256(client_secret, X-WHOOP-Signature-Timestamp + rawBody))
// Docs: https://developer.whoop.com/docs/developing/webhooks/
function verifyWhoopSignature(rawBody, signature, timestamp, secret) {
  if (!signature || !timestamp || !secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(String(timestamp))
    .update(rawBody)
    .digest('base64');
  return timingSafeEqualString(signature, expected);
}

function send(res, status, body) {
  const payload = body == null ? '' : String(body);
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(payload);
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function forwardToRoutine(event) {
  if (!ROUTINE_WEBHOOK_URL || !ROUTINE_WEBHOOK_SECRET) {
    console.log('forward skipped: ROUTINE_WEBHOOK_URL or ROUTINE_WEBHOOK_SECRET is not set');
    return;
  }

  const payload = JSON.stringify({
    source: 'whoop',
    type: event.type,
    id: event.id,
    user_id: event.user_id,
    trace_id: event.trace_id,
  });

  const started = Date.now();
  try {
    const response = await fetch(ROUTINE_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ROUTINE_WEBHOOK_SECRET}`,
        'Content-Type': 'application/json',
      },
      body: payload,
    });
    const text = await response.text().catch(() => '');
    console.log(
      `routine forward status=${response.status} type=${event.type} id=${event.id} user_id=${event.user_id} trace_id=${event.trace_id} ms=${Date.now() - started} body_len=${text.length}`
    );
  } catch (err) {
    console.log(
      `routine forward error type=${event.type} id=${event.id} user_id=${event.user_id} trace_id=${event.trace_id} ms=${Date.now() - started} message=${err && err.message}`
    );
  }
}

async function handleWhoopWebhook(req, res) {
  const rawBody = await readRawBody(req);
  const signature = req.headers['x-whoop-signature'];
  const timestamp = req.headers['x-whoop-signature-timestamp'];

  if (!WHOOP_CLIENT_SECRET) {
    console.log('reject: WHOOP_CLIENT_SECRET is not set');
    send(res, 500, 'server misconfigured');
    return;
  }

  if (!verifyWhoopSignature(rawBody, signature, timestamp, WHOOP_CLIENT_SECRET)) {
    console.log('reject: invalid whoop signature');
    send(res, 401, 'unauthorized');
    return;
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    console.log('valid signature but body is not json');
    send(res, 200, 'ok');
    return;
  }

  console.log(
    `accepted whoop webhook type=${event.type} id=${event.id} user_id=${event.user_id} trace_id=${event.trace_id}`
  );
  send(res, 200, 'ok');
  setImmediate(() => {
    forwardToRoutine(event).catch((err) => {
      console.log(`routine forward unexpected error message=${err && err.message}`);
    });
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/') {
    send(res, 200, 'ok');
    return;
  }

  if (req.method === 'POST' && url.pathname === '/whoop/webhook') {
    handleWhoopWebhook(req, res).catch((err) => {
      console.log(`webhook handler error message=${err && err.message}`);
      if (!res.headersSent) send(res, 500, 'error');
    });
    return;
  }

  send(res, 404, 'not found');
});

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`whoop-webhook-relay listening on 0.0.0.0:${PORT}`);
    console.log(
      `config: whoop_secret=${WHOOP_CLIENT_SECRET ? 'set' : 'missing'} routine_url=${ROUTINE_WEBHOOK_URL ? 'set' : 'missing'} routine_secret=${ROUTINE_WEBHOOK_SECRET ? 'set' : 'missing'}`
    );
  });
}

module.exports = {
  verifyWhoopSignature,
  server,
};
