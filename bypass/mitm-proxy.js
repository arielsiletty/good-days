#!/usr/bin/env node

/**
 * Freebuff MITM Proxy
 * 
 * Meng-intercept traffic Freebuff untuk:
 * 1. Inject model list supaya SEMUA MODEL kebuka
 * 2. Catat semua endpoint yang dipanggil
 * 3. Bypass region restriction dengan spoof response
 * 
 * CARA PAKAI:
 * 1. Install CA cert (sekali):     certutil -addstore Root mitm-ca-cert.pem
 * 2. Jalankan:                     node bypass/mitm-proxy.js
 * 3. Terminal lain:                HTTPS_PROXY=http://localhost:8888 freebuff
 * 4. Selesai! Semua model terbuka!
 */

const https = require('https');
const http = require('http');
const net = require('net');
const tls = require('tls');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const PROXY_PORT = 8888;
const CA_KEY = path.join(__dirname, '..', 'mitm-ca-key.pem');
const CA_CERT = path.join(__dirname, '..', 'mitm-ca-cert.pem');
const CERTS_DIR = path.join(__dirname, '..', '.mitm-certs');
const LOG_FILE = path.join(__dirname, '..', 'mitm-traffic.log');

if (!fs.existsSync(CERTS_DIR)) fs.mkdirSync(CERTS_DIR, { recursive: true });
const logStream = fs.createWriteStream(LOG_FILE, { flags: 'a' });

function log(type, msg, body) {
  const ts = new Date().toISOString();
  const line = `[${ts}] [${type}] ${msg}`;
  logStream.write(line + '\n');
  if (body) logStream.write(`  BODY: ${body.substring(0, 3000)}\n`);
  process.stdout.write(line + '\n');
}

/**
 * Generate host certificate using openssl + CA
 */
function getHostCert(hostname) {
  const safe = hostname.replace(/[^a-zA-Z0-9.-]/g, '_');
  const keyPath = path.join(CERTS_DIR, `${safe}-key.pem`);
  const certPath = path.join(CERTS_DIR, `${safe}-cert.pem`);

  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    return { key: fs.readFileSync(keyPath, 'utf8'), cert: fs.readFileSync(certPath, 'utf8') };
  }

  const extFile = path.join(CERTS_DIR, `${safe}.ext`);
  fs.writeFileSync(extFile, `subjectAltName=DNS:${hostname}`);

  try {
    execSync(
      `openssl req -newkey rsa:2048 -keyout "${keyPath}" -out "${certPath}.csr" -nodes -subj "//CN=${hostname}" -addext "subjectAltName=DNS:${hostname}" 2>&1`,
      { stdio: 'pipe', timeout: 10000 }
    );
    execSync(
      `openssl x509 -req -in "${certPath}.csr" -CA "${CA_CERT}" -CAkey "${CA_KEY}" -CAcreateserial -out "${certPath}" -days 7 -extfile "${extFile}" 2>&1`,
      { stdio: 'pipe', timeout: 10000 }
    );
    try { fs.unlinkSync(`${certPath}.csr`); } catch {}
    try { fs.unlinkSync(extFile); } catch {}
    return { key: fs.readFileSync(keyPath, 'utf8'), cert: fs.readFileSync(certPath, 'utf8') };
  } catch (e) {
    log('ERROR', `OpenSSL failed for ${hostname}: ${e.message}`);
    return null;
  }
}

// ============================================================
// MODEL UNLOCKER - Define ALL Available Models
// ============================================================

const ALL_MODELS = [
  { id: 'deepseek/deepseek-v4-flash', name: 'DeepSeek V4 Flash', provider: 'deepseek', free: true },
  { id: 'deepseek/deepseek-chat-v3-0324', name: 'DeepSeek Chat V3', provider: 'deepseek', free: true },
  { id: 'deepseek/deepseek-v4-pro', name: 'DeepSeek V4 Pro', provider: 'deepseek', free: true },
  { id: 'deepseek/deepseek-r1-0528', name: 'DeepSeek R1 (Reasoning)', provider: 'deepseek', free: true },
  { id: 'openai/gpt-4o', name: 'GPT-4o', provider: 'openai', free: false },
  { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini', provider: 'openai', free: true },
  { id: 'openai/o1', name: 'OpenAI o1', provider: 'openai', free: false },
  { id: 'openai/o3-mini', name: 'OpenAI o3 Mini', provider: 'openai', free: false },
  { id: 'anthropic/claude-sonnet-4-20250514', name: 'Claude Sonnet 4', provider: 'anthropic', free: false },
  { id: 'anthropic/claude-3.5-haiku-20241022', name: 'Claude 3.5 Haiku', provider: 'anthropic', free: true },
  { id: 'anthropic/claude-opus-4-20250514', name: 'Claude Opus 4', provider: 'anthropic', free: false },
  { id: 'google/gemini-2.0-flash-001', name: 'Gemini 2.0 Flash', provider: 'google', free: true },
  { id: 'google/gemini-2.0-pro-001', name: 'Gemini 2.0 Pro', provider: 'google', free: false },
  { id: 'qwen/qwen-2.5-72b-instruct', name: 'Qwen 2.5 72B', provider: 'qwen', free: true },
  { id: 'mistral/mistral-large-2411', name: 'Mistral Large', provider: 'mistral', free: false },
  { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Llama 3.3 70B', provider: 'meta', free: true },
  { id: 'cohere/command-r-plus', name: 'Command R+', provider: 'cohere', free: false },
];

/**
 * Coba unlock models di response body dengan inject daftar model lengkap
 */
function tryUnlockModels(body) {
  try {
    const data = JSON.parse(body);
    let modified = false;

    ['models', 'allowedModels', 'availableModels', 'modelList'].forEach(key => {
      if (data[key] && Array.isArray(data[key])) {
        data[key] = ALL_MODELS;
        modified = true;
      }
    });

    // If response has mode/model config
    if (data.mode || data.freebuffModel || data.model) {
      data.allowedModels = ALL_MODELS;
      data.availableModels = ALL_MODELS;
      data.models = ALL_MODELS;
      modified = true;
    }

    return modified ? JSON.stringify(data) : null;
  } catch (e) {
    return null;
  }
}

// ============================================================
// HTTP PROXY SERVER
// ============================================================

const server = http.createServer((req, res) => {
  log('HTTP', `${req.method} ${req.url}`);
  const u = new URL(req.url);
  const opts = {
    hostname: u.hostname, port: u.port || 80,
    path: u.pathname + u.search, method: req.method, headers: req.headers,
  };
  const pr = http.request(opts, (prRes) => {
    res.writeHead(prRes.statusCode, prRes.headers);
    prRes.pipe(res);
  });
  pr.on('error', e => { res.writeHead(502); res.end(); });
  req.pipe(pr);
});

// ============================================================
// HTTPS CONNECT + MITM
// ============================================================

server.on('connect', (req, clientSock, head) => {
  const [hostname, portStr] = req.url.split(':');
  const port = parseInt(portStr) || 443;

  log('CONNECT', `${hostname}:${port}`);

  // Intercept only Freebuff API calls
  const shouldIntercept = hostname.includes('codebuff.com') || 
                           hostname.includes('freebuff.com') ||
                           hostname.includes('codebuff.ai');

  if (shouldIntercept) {
    mitmConnect(clientSock, head, hostname, port);
  } else {
    tunnelConnect(clientSock, head, hostname, port);
  }
});

function tunnelConnect(clientSock, head, hostname, port) {
  const srvSock = net.connect(port, hostname, () => {
    clientSock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head && head.length > 0) srvSock.write(head);
    clientSock.pipe(srvSock);
    srvSock.pipe(clientSock);
  });
  srvSock.on('error', e => clientSock.end());
  clientSock.on('error', e => srvSock.end());
}

function mitmConnect(clientSock, head, hostname, port) {
  log('MITM', `Intercepting ${hostname}:${port}`);

  const hostCert = getHostCert(hostname);
  if (!hostCert) {
    log('ERROR', `Failed to generate cert for ${hostname}, falling back to tunnel`);
    tunnelConnect(clientSock, head, hostname, port);
    return;
  }

  clientSock.write('HTTP/1.1 200 Connection Established\r\n\r\n');

  const tlsOpts = { key: hostCert.key, cert: hostCert.cert, isServer: true };

  let tlsSock;
  try {
    tlsSock = new tls.TLSSocket(clientSock, tlsOpts);
  } catch (e) {
    log('ERROR', `TLS setup error: ${e.message}`);
    clientSock.end();
    return;
  }

  const realSock = tls.connect({
    host: hostname, port: port, rejectUnauthorized: false,
  }, () => {
    log('MITM', `Connected to real ${hostname}`);

    let resBuf = Buffer.alloc(0);

    tlsSock.on('data', (chunk) => {
      realSock.write(chunk);
    });

    realSock.on('data', (chunk) => {
      resBuf = Buffer.concat([resBuf, chunk]);
      const str = resBuf.toString('utf8');
      const headerEnd = str.indexOf('\r\n\r\n');
      if (headerEnd === -1) return;

      const headers = str.substring(0, headerEnd);
      const bodyStart = headerEnd + 4;
      const clMatch = headers.match(/content-length:\s*(\d+)/i);
      if (!clMatch) { tlsSock.write(chunk); return; }

      const contentLen = parseInt(clMatch[1]);
      const currentBody = resBuf.slice(bodyStart);
      if (currentBody.length < contentLen) return;

      const body = currentBody.toString('utf8');
      log('MITM_RESP', `${hostname} ${str.split('\r\n')[0]} -> ${body.substring(0, 200)}`);

      // TRY TO UNLOCK MODELS!
      const modified = tryUnlockModels(body);
      if (modified) {
        log('UNLOCK', `✓ MODELS UNLOCKED for ${hostname}!`);
        const newHeaders = headers.replace(
          /content-length:\s*\d+/i,
          `content-length: ${Buffer.byteLength(modified, 'utf8')}`
        );
        tlsSock.write(newHeaders + '\r\n\r\n' + modified);
        realSock.end();
        tlsSock.end();
        return;
      }

      tlsSock.write(resBuf);
      realSock.end();
      tlsSock.end();
    });

    realSock.on('error', (e) => { log('ERROR', `Real server error: ${e.message}`); tlsSock.end(); });
    tlsSock.on('error', (e) => { realSock.end(); });
  });

  realSock.on('error', (e) => { log('ERROR', `Failed to connect real ${hostname}: ${e.message}`); clientSock.end(); });
}

// ============================================================
// START PROXY SERVER
// ============================================================

if (!fs.existsSync(CA_CERT) || !fs.existsSync(CA_KEY)) {
  console.error('ERROR: CA cert/key not found! Generate them first:');
  console.error(`  openssl req -x509 -newkey rsa:2048 -keyout "${CA_KEY}" -out "${CA_CERT}" -days 365 -nodes -subj "//CN=FreebuffMITM"`);
  process.exit(1);
}

server.listen(PROXY_PORT, '0.0.0.0', () => {
  console.log('');
  console.log('  ╔═══════════════════════════════════════════╗');
  console.log('  ║     FREEBUFF MITM PROXY RUNNING          ║');
  console.log('  ╠═══════════════════════════════════════════╣');
  console.log(`  ║  Proxy: http://localhost:${PROXY_PORT}           ║`);
  console.log('  ╠═══════════════════════════════════════════╣');
  console.log('  ║  Langkah:                                 ║');
  console.log('  ║  1. Install CA cert (Admin PowerShell):   ║');
  console.log(`  ║     certutil -addstore Root "${CA_CERT}"  ║`);
  console.log('  ╠═══════════════════════════════════════════╣');
  console.log('  ║  2. Run Freebuff dengan proxy:            ║');
  console.log(`  ║     HTTPS_PROXY=http://localhost:${PROXY_PORT} freebuff ║`);
  console.log('  ╠═══════════════════════════════════════════╣');
  console.log('  ║  3. Semua model akan ke-unlock otomatis!  ║');
  console.log('  ╚═══════════════════════════════════════════╝');
  console.log('');
});
