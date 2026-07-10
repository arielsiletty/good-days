#!/usr/bin/env node

/**
 * Freebuff Binary Patcher v1
 * 
 * Mencari dan mempatch "limited" string di binary
 * agar comparison `=== "limited"` tidak pernah match,
 * sehingga akses selalu fallback ke "full".
 * 
 * Cara pakai:
 *   node bypass/patch-binary.js          ← Patch binary
 *   node bypass/patch-binary.js restore  ← Restore dari backup
 */

const fs = require('fs');
const path = require('path');

const BINARY = path.join(process.env.USERPROFILE || '~', '.config', 'manicode', 'freebuff.exe');
const BACKUP = BINARY + '.backup';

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

  // 3. Find all occurrences of "limited" with context
  const pattern = /limited/g;
  let match;
  const results = [];

  while ((match = pattern.exec(text)) !== null) {
    const start = Math.max(0, match.index - 40);
    const end = Math.min(text.length, match.index + match[0].length + 40);
    const context = text.slice(start, end)
      .replace(/\0/g, '.')
      .replace(/\n/g, ' ')
      .replace(/\r/g, '');
    
    results.push({
      offset: match.index,
      context: context,
      isAccessRelated: /access|tier|full/.test(context.toLowerCase())
    });
  }

  console.log(`\n📊 Found "${pattern.source}" ${results.length} times in binary`);
  
  // Show access-related matches
  const accessRelated = results.filter(r => r.isAccessRelated);
  if (accessRelated.length > 0) {
    console.log('\n🎯 Access-tier related matches:');
    accessRelated.forEach((r, i) => {
      console.log(`  ${i + 1}. Offset ${r.offset}: ...${r.context}...`);
    });
  } else {
    console.log('\n⚠️  No direct access-tier related matches found');
  }

  // 4. Patch ALL access-related occurrences
  if (accessRelated.length > 0) {
    const sorted = [...accessRelated].sort((a, b) => b.offset - a.offset);
    let patched = 0;
    
    for (const r of sorted) {
      const actualBytes = data.slice(r.offset, r.offset + 7).toString('ascii');
      if (actualBytes === 'limited') {
        console.log(`  ✅ Patching at offset ${r.offset}`);
        for (let i = 0; i < 7; i++) data[r.offset + i] = 0x78; // 'x'
        patched++;
      }
    }
    
    if (patched > 0) {
      fs.writeFileSync(BINARY, data);
      console.log(`\n✅ Patched ${patched} occurrence(s)!`);
      console.log('📝 Try running: freebuff');
      console.log('⚠️  If it crashes, restore: node bypass/patch-binary.js restore');
    } else {
      console.log('❌ No patches applied - byte mismatch');
    }
  } else {
    console.log('⚠️  No access-related matches to patch safely');
  }
}

main();
