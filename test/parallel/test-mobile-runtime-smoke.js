'use strict';

// Device smoke test for the mobile runtime. Unlike most of the upstream suite,
// this file deliberately avoids child processes and the Node test runner so it
// can be launched by the Android/iOS test apps on a physical device.

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

async function main() {
  assert.equal(process.versions.node, '22.24.0');
  assert.equal(process.versions.modules, '127');
  assert.ok(Number(process.versions.napi) >= 10);
  if (process.versions.mobile) {
    assert.equal(process.versions.mobile, '22.24.0');
  }

  // CommonJS, ESM built-ins, file system, crypto and compression.
  const pathModule = await import('node:path');
  assert.equal(pathModule.join('a', 'b'), path.join('a', 'b'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'node-mobile-smoke-'));
  try {
    const file = path.join(dir, 'roundtrip.txt');
    fs.writeFileSync(file, 'nodejs-mobile\n');
    assert.equal(fs.readFileSync(file, 'utf8'), 'nodejs-mobile\n');
    assert.equal(
      crypto.createHash('sha256').update('nodejs-mobile').digest('hex'),
      '31254b9179bba063685fc20ac5fc013a769f81bc6e56946f607813f95da17d1b');
    const compressed = zlib.gzipSync(Buffer.from('nodejs-mobile'));
    assert.equal(zlib.gunzipSync(compressed).toString(), 'nodejs-mobile');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // A loopback HTTP round trip exercises libuv's event loop without a process.
  await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => res.end('ok'));
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      http.get({ host: '127.0.0.1', port, path: '/', timeout: 5000 }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          server.close((err) => {
            if (err) return reject(err);
            try {
              assert.equal(res.statusCode, 200);
              assert.equal(body, 'ok');
              resolve();
            } catch (assertionError) {
              reject(assertionError);
            }
          });
        });
      }).on('error', (err) => {
        server.close(() => reject(err));
      });
    });
  });

  console.log(`MOBILE_SMOKE_OK node=${process.versions.node} modules=${process.versions.modules} napi=${process.versions.napi}`);
}

main().catch((err) => {
  console.error('MOBILE_SMOKE_FAIL');
  console.error(err && err.stack ? err.stack : err);
  process.exitCode = 1;
});
