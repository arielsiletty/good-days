#!/usr/bin/env node
/**
 * Freebuff Binary Patcher - Final
 * 
 * Target offset spesifik yang sudah dianalisa dari JS bundle.
 * Patch semua string "limited" → "xxxxxxx" agar akses selalu full.
 * 
 * Cara pakai:
 *   node bypass/apply-patch.js          ← Patch binary
 *   node bypass/apply-patch.js restore  ← Restore backup
 */
const fs = require('fs');
const path = require('path');

const BINARY = path.join(process.env.USERPROFILE || process.env.HOME || '~', '.config', 'manicode', 'freebuff.exe');
const BACKUP = BINARY + '.backup';

const cmd = process.argv[2];
if (cmd === 'restore') {
  if (!fs.existsSync(BACKUP)) return console.log('❌ No backup found');
  fs.copyFileSync(BACKUP, BINARY);
  return console.log('✅ Restored from backup!');
}

// Create backup
if (!fs.existsSync(BACKUP)) {
  console.log('📦 Creating backup...');
  fs.copyFileSync(BINARY, BACKUP);
  console.log('✅ Backup created');
}

const data = fs.readFileSync(BINARY);
let count = 0;

// Target specific offsets from JS code region analysis
const offsets = [
  // VNH function and related model filters
  98643086, 98643144, 98643201, 98643373,
  // UI comparison code
  104237271, 104240206, 104856038, 105122812,
  105257743, 105257765, 105265024, 105265271,
  105273107, 105273240, 105273250, 105273379,
  105273400, 105273445, 105273469, 105273821,
  // Additional occurrences
  97754307, 98611209,
  102171515, 102205586, 102205643, 102393793, 102393883,
  104237687, 104368773, 105104642, 105126683,
  105180783, 105219284, 105219507, 105277311, 105283432
];

for (const off of offsets) {
  let match = true;
  for (let i = 0; i < 7; i++) {
    if (data[off + i] !== Buffer.from('limited', 'ascii')[i]) { match = false; break; }
  }
  if (match) {
    for (let i = 0; i < 7; i++) data[off + i] = 0x78; // 'x'
    count++;
  }
}

console.log(`Patched ${count} occurrences`);
if (count > 0) {
  fs.writeFileSync(BINARY, data);
  console.log('✅ Binary written successfully!');
  console.log('Run: freebuff');
} else {
  console.log('❌ No patches applied - binary might already be patched or need restore');
}
