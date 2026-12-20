'use strict';

// CPU/memory workload for comparing two mobile builds on the same device.
// Start-up time must be measured by the embedding app: JavaScript cannot time
// the native runtime initialization that happens before this file executes.

const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { performance } = require('node:perf_hooks');

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function measure(name, samples, fn) {
  for (let i = 0; i < 3; i++) fn();
  const times = [];
  for (let i = 0; i < samples; i++) {
    const start = performance.now();
    fn();
    times.push(performance.now() - start);
  }
  return { name, median_ms: Number(median(times).toFixed(3)), samples };
}

const oneMiB = Buffer.alloc(1024 * 1024, 0x61);
const compressedOneMiB = zlib.deflateSync(oneMiB);
const json = Buffer.from(JSON.stringify({ items: Array.from({ length: 1000 }, (_, i) => ({ i, value: `item-${i}` })) }));
const results = [
  measure('sha256_1MiB', 20, () => crypto.createHash('sha256').update(oneMiB).digest()),
  measure('deflate_1MiB', 12, () => zlib.deflateSync(oneMiB)),
  measure('inflate_1MiB', 12, () => zlib.inflateSync(compressedOneMiB)),
  measure('json_parse_1000', 40, () => JSON.parse(json)),
];
const memory = process.memoryUsage();
console.log('MOBILE_BENCHMARK_RESULT ' + JSON.stringify({
  node: process.versions.node,
  mobile: process.versions.mobile || null,
  platform: process.platform,
  arch: process.arch,
  results,
  memory_bytes: { rss: memory.rss, heapUsed: memory.heapUsed },
}));
