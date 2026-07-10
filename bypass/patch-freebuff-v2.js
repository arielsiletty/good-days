#!/usr/bin/env node

/**
 * Freebuff Binary Patcher v2
 * 
 * Target ONLY JS code region (skip WebKit/Bun runtime strings).
 * Patch semua perbandingan "limited" di JS bundle.
 * 
 * Cara pakai:
 *   node bypass/patch-freebuff-v2.js          ← Patch binary
 *   node bypass/patch-freebuff-v2.js restore  ← Restore backup
 */

const fs = require('fs');
const path = require('path');

const BINARY = path.join(process.env.USERPROFILE || process.env.HOME || '~', '.config', 'manicode', 'freebuff.exe');
const BACKUP = BINARY + '.backup';

// JS code region boundaries (Bun JS bundle)
const JS_START = 97000000;
const JS_END = 122000000;

function main() {
  const cmd = process.argv[2];

  if (cmd === 'restore') {
    if (!fs.existsSync(BACKUP)) {
      console.error('❌ No backup found at:', BACKUP);
      process.exit(1);
    }
    fs.copyFileSync(BACKUP, BINARY);
    console.log('✅ Restored from backup!');
    return;
  }

  // 1. Backup
  if (!fs.existsSync(BACKUP)) {
    console.log('📦 Creating backup...');
    fs.copyFileSync(BINARY, BACKUP);
    console.log('✅ Backup created:', BACKUP);
  } else {
    console.log('ℹ️  Backup already exists');
  }

  // 2. Read binary
  console.log('🔍 Reading binary...');
  const data = fs.readFileSync(BINARY);
  const text = data.toString('latin1');

  // 3. Find ALL occurrences of "limited" in JS code region
  const results = [];
  let startSearch = 0;

  while (true) {
    const idx = text.indexOf('limited', startSearch);
    if (idx === -1) break;
    
    const inJsRegion = idx >= JS_START && idx < JS_END;
    
    if (inJsRegion) {
      const ctxStart = Math.max(0, idx - 50);
      const ctxEnd = Math.min(text.length, idx + 50);
      const ctx = text.slice(ctxStart, ctxEnd)
        .replace(/\0/g, '.')
        .replace(/\n/g, ' ')
        .replace(/\r/g, '');
      
      results.push({ offset: idx, context: ctx });
    }
    
    startSearch = idx + 1;
  }

  console.log(`\n📊 JS code region: ${results.length} "limited" occurrences found`);

  console.log('\n🎯 Key occurrences:');
  results.forEach((r, i) => {
    const tag = r.context.includes('===') || 
                r.context.includes('accessTier') ? ' ⬅️ CRITICAL' : '';
    console.log(`  [${r.offset}]${tag} ...${r.context}...`);
  });

  // 4. PATCH: Replace "limited" with "xxxxxxx" (same length, 7 chars)
  console.log('\n🔧 Patching...');
  
  let patched = 0;

  for (const r of results) {
    let match = true;
    const expected = Buffer.from('limited', 'ascii');
    for (let i = 0; i < 7; i++) {
      if (data[r.offset + i] !== expected[i]) { match = false; break; }
    }
    
    if (!match) {
      console.log(`  ⚠️  Offset ${r.offset}: byte mismatch, skipping`);
      continue;
    }
    
    // Patch to "xxxxxxx"
    for (let i = 0; i < 7; i++) data[r.offset + i] = 0x78;
    patched++;
  }

  console.log(`\n📊 Results: ${patched} patched`);

  if (patched > 0) {
    try {
      fs.writeFileSync(BINARY, data);
      console.log('\n✅ Binary patched successfully!');
      console.log('   Run: freebuff');
      console.log('   To restore: node bypass/patch-freebuff-v2.js restore');
      
      const stats = fs.statSync(BINARY);
      console.log(`   File size: ${stats.size} bytes`);
    } catch (e) {
      console.error(`\n❌ Failed to write: ${e.message}`);
      console.log('   Binary might be in use. Close Freebuff first.');
    }
  } else {
    console.log('\n❌ No patches applied');
  }
}

main();
