#!/usr/bin/env node

/**
 * Freebuff Binary Patcher - Linux Edition v3
 * 
 * PRINSIP:
 *   Sama seperti versi Windows: string "limited" di JS bundle diganti "xxxxxxx"
 *   sehingga comparison `=== "limited"` TIDAK PERNAH MATCH → fallback ke "full"
 * 
 * BEDANYA:
 *   - Binary Linux adalah ELF, bukan PE (Windows)
 *   - JS bundle ada di section `.bun` (bukan region 97-122MB seperti Windows)
 *   - Script ini auto-detect section `.bun` dari ELF headers
 *
 * Cara pakai:
 *   node bypass/patch-freebuff-linux.js          ← Patch binary
 *   node bypass/patch-freebuff-linux.js restore  ← Restore backup
 *   node bypass/patch-freebuff-linux.js analyze  ← Analisa aja (gak patch)
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// ============================================================
// KONFIGURASI
// ============================================================

// Di Linux: binary ada di ~/.config/manicode/freebuff (ELF)
// Di Windows: binary ada di ~/.config/manicode/freebuff.exe (PE)
const HOME = process.env.HOME || process.env.USERPROFILE || '/root';
const MANICODE = path.join(HOME, '.config', 'manicode');
const BINARY = path.join(MANICODE, 'freebuff');
const BACKUP = BINARY + '.backup';

// Fallback offsets kalo readelf gagal (untuk freebuff v0.0.122 linux-x64)
const FALLBACK_BUN_OFFSET = 0x5a28000;   // 94,535,680
const FALLBACK_BUN_SIZE   = 0x1c3e3ad;   // 29,685,021

// ============================================================
// ELF PARSER - Deteksi section .bun
// ============================================================

function detectBunSection(binaryPath) {
  try {
    // Coba baca pake readelf
    const output = execSync(
      `readelf -S "${binaryPath}" 2>/dev/null | grep '\\\\.bun' | head -1`,
      { encoding: 'utf8', timeout: 5000 }
    ).trim();

    if (output) {
      // Parse readelf output: [25] .bun PROGBITS 0x5e88000 0x5a28000 0x1c3e3ad 0x0 WA 0 0 16384
      const parts = output.split(/\s+/);
      // Kolom: [Nr], Name, Type, Address, Offset, Size, EntSize, Flags, Link, Info, Align
      // Index:   0     1      2       3       4      5       6      7      8     9     10
      const offsetStr = parts[4]; // e.g., "0x5a28000"
      const sizeStr = parts[5];   // e.g., "0x1c3e3ad"

      if (offsetStr && sizeStr) {
        const offset = parseInt(offsetStr, 16);
        const size = parseInt(sizeStr, 16);
        console.log(`  ℹ️  Detected .bun section: offset=0x${offset.toString(16)} (${offset}), size=0x${size.toString(16)} (${size})`);
        return { offset, size };
      }
    }
  } catch (e) {
    console.log(`  ⚠️  readelf not available: ${e.message}`);
  }

  // Fallback: parse ELF header manually
  try {
    const fd = fs.openSync(binaryPath, 'r');
    const buf = Buffer.alloc(64);
    fs.readSync(fd, buf, 0, 64, 0);

    // ELF header: e_shoff (section header offset) at offset 0x28 for ELF64
    const e_shoff = buf.readBigUInt64LE(0x28);
    const e_shentsize = buf.readUInt16LE(0x3A);
    const e_shnum = buf.readUInt16LE(0x3C);
    const e_shstrndx = buf.readUInt16LE(0x3E);

    console.log(`  ℹ️  ELF sections: ${e_shnum}, section header at 0x${e_shoff.toString(16)}`);

    // Read section name string table
    const shstrtab_offset = Number(e_shoff) + e_shentsize * e_shstrndx;
    const shstrtab_buf = Buffer.alloc(16);
    fs.readSync(fd, shstrtab_buf, 0, 16, shstrtab_offset);
    const shstrtab_off = shstrtab_buf.readBigUInt64LE(0x08);

    // Read section names
    const shstrtab_size = 128 * 1024; // Assume 128KB max for strtab
    const names_buf = Buffer.alloc(shstrtab_size);
    fs.readSync(fd, names_buf, 0, shstrtab_size, Number(shstrtab_off));

    // Iterate through sections
    for (let i = 0; i < Number(e_shnum); i++) {
      const sh_offset = Number(e_shoff) + e_shentsize * i;
      const sh_buf = Buffer.alloc(e_shentsize);
      fs.readSync(fd, sh_buf, 0, e_shentsize, sh_offset);

      const sh_name_idx = sh_buf.readUInt32LE(0);
      const sh_type = sh_buf.readUInt32LE(4);
      const sh_flags = sh_buf.readBigUInt64LE(8);
      const sh_addr = sh_buf.readBigUInt64LE(0x10);
      const sh_offset_val = sh_buf.readBigUInt64LE(0x18);
      const sh_size = sh_buf.readBigUInt64LE(0x20);

      // Read section name
      let name = '';
      for (let j = sh_name_idx; j < shstrtab_size; j++) {
        if (names_buf[j] === 0) break;
        name += String.fromCharCode(names_buf[j]);
      }

      if (name === '.bun') {
        fs.closeSync(fd);
        console.log(`  ℹ️  Found .bun via ELF parse: offset=0x${sh_offset_val.toString(16)}, size=0x${sh_size.toString(16)}`);
        return { offset: Number(sh_offset_val), size: Number(sh_size) };
      }
    }
    fs.closeSync(fd);
  } catch (e) {
    console.log(`  ⚠️  ELF parse failed: ${e.message}`);
  }

  // Final fallback
  console.log(`  ⚠️  Using fallback offsets (binary v0.0.122 linux-x64)`);
  return { offset: FALLBACK_BUN_OFFSET, size: FALLBACK_BUN_SIZE };
}

// ============================================================
// MAIN
// ============================================================

function main() {
  const cmd = process.argv[2];

  // Validasi binary exists
  if (!fs.existsSync(BINARY)) {
    console.error(`❌ Freebuff binary not found at: ${BINARY}`);
    console.error(`   Is Freebuff installed? Try: which freebuff`);
    process.exit(1);
  }

  console.log('');
  console.log('  ╔═══════════════════════════════════════════╗');
  console.log('  ║   FREEBUFF BINARY PATCHER - LINUX        ║');
  console.log('  ╠═══════════════════════════════════════════╣');
  console.log(`  ║  Binary: ${path.basename(BINARY)}`);
  console.log(`  ║  OS:     linux (${process.arch})`);
  console.log('  ╚═══════════════════════════════════════════╝');
  console.log('');

  // === RESTORE ===
  if (cmd === 'restore') {
    if (!fs.existsSync(BACKUP)) {
      console.error('❌ No backup found at:', BACKUP);
      process.exit(1);
    }
    fs.copyFileSync(BACKUP, BINARY);
    console.log('✅ Binary restored from backup!');
    console.log('   Run: freebuff');
    return;
  }

  // === ANALYZE ===
  if (cmd === 'analyze') {
    console.log('🔍 Analysis mode (no patches applied)');
    console.log('');

    const { offset: bunOff, size: bunSize } = detectBunSection(BINARY);
    const bunEnd = bunOff + bunSize;
    const fileSize = fs.statSync(BINARY).size;

    console.log(`\n📊 Binary: ${BINARY}`);
    console.log(`   File size: ${fileSize} bytes (${(fileSize / 1024 / 1024).toFixed(1)} MB)`);
    console.log(`   .bun section: ${bunOff} - ${bunEnd} (${(bunSize / 1024 / 1024).toFixed(1)} MB)`);
    console.log(`   .bun end vs file size: ${bunEnd - fileSize > 0 ? '⚠️  .bun extends ' + (bunEnd - fileSize) + ' bytes beyond file' : '✅ .bun within file'}`);

    const data = fs.readFileSync(BINARY);
    const results = [];
    let searchPos = bunOff;
    const searchEnd = Math.min(bunEnd, data.length);

    while (true) {
      const idx = data.indexOf(Buffer.from('limited', 'ascii'), searchPos);
      if (idx === -1 || idx >= searchEnd) break;

      // Extract context
      const ctxStart = Math.max(0, idx - 50);
      const ctxEnd = Math.min(data.length, idx + 57);
      const context = data.slice(ctxStart, ctxEnd).toString('latin1')
        .replace(/\0/g, '.')
        .replace(/\n/g, ' ')
        .replace(/\r/g, '');

      const isAccessTier = context.includes('===') || 
                           context.includes('accessTier') ||
                           context.includes('tier');

      results.push({
        offset: idx,
        fileOffset: idx,
        context,
        isAccessTier,
        tag: isAccessTier ? '⬅️ ACCESS TIER' : ''
      });
      searchPos = idx + 1;
    }

    console.log(`\n📊 Found ${results.length} "limited" in .bun section`);
    console.log('');
    console.log('🎯 Access-tier related:');
    results.filter(r => r.isAccessTier).forEach((r, i) => {
      console.log(`  [${r.offset}] ${r.tag} ...${r.context}...`);
    });

    if (results.filter(r => !r.isAccessTier).length > 0) {
      console.log(`\n📝 Other (${results.filter(r => !r.isAccessTier).length} occurrences):`);
      results.filter(r => !r.isAccessTier).forEach((r, i) => {
        if (i < 10) console.log(`  [${r.offset}] ...${r.context}...`);
      });
      if (results.filter(r => !r.isAccessTier).length > 10) {
        console.log(`  ... and ${results.filter(r => !r.isAccessTier).length - 10} more`);
      }
    }
    return;
  }

  // === PATCH ===
  console.log('🔍 Detecting .bun section...');
  const { offset: bunOff, size: bunSize } = detectBunSection(BINARY);
  const bunEnd = bunOff + bunSize;
  const fileSize = fs.statSync(BINARY).size;

  console.log(`\n📋 Binary info:`);
  console.log(`   File: ${BINARY}`);
  console.log(`   Size: ${fileSize} bytes (${(fileSize / 1024 / 1024).toFixed(1)} MB)`);
  console.log(`   .bun: offset=${bunOff}, size=${bunSize} (${(bunSize / 1024 / 1024).toFixed(1)} MB)`);

  if (bunEnd > fileSize) {
    console.log(`   ⚠️  .bun section (ends at ${bunEnd}) is larger than file (${fileSize})`);
    console.log(`   ℹ️  Will scan up to end of file`);
  }

  // 1. Backup
  if (!fs.existsSync(BACKUP)) {
    console.log('\n📦 Creating backup...');
    fs.copyFileSync(BINARY, BACKUP);
    const stat = fs.statSync(BACKUP);
    console.log(`   ✅ Backup: ${BACKUP} (${stat.size} bytes)`);
  } else {
    console.log('\nℹ️  Backup already exists');
  }

  // 2. Read binary
  console.log('\n🔍 Reading binary...');
  const data = fs.readFileSync(BINARY);

  // 3. Find ALL "limited" in .bun section
  const results = [];
  let searchPos = bunOff;
  const searchEnd = Math.min(bunEnd, data.length);

  while (true) {
    const idx = data.indexOf(Buffer.from('limited', 'ascii'), searchPos);
    if (idx === -1 || idx >= searchEnd) break;
    results.push({ offset: idx });
    searchPos = idx + 1;
  }

  console.log(`   Found ${results.length} "limited" in .bun section`);

  // 4. PATCH: Replace "limited" with "xxxxxxx"
  console.log('\n🔧 Patching...');
  let patched = 0;
  let skipped = 0;
  const PATCH_STRING = Buffer.from('limited', 'ascii');

  for (const r of results) {
    // Verify it's really "limited" (7 bytes) before patching
    const actual = data.slice(r.offset, r.offset + 7);
    if (!actual.equals(PATCH_STRING)) {
      skipped++;
      continue;
    }

    // Patch to "xxxxxxx" (7 x 'x' = 0x78 each)
    data.fill(0x78, r.offset, r.offset + 7);
    patched++;
  }

  console.log(`   ✅ Patched: ${patched}`);
  console.log(`   ⏭️  Skipped: ${skipped}`);

  // 5. Write back
  if (patched > 0) {
    try {
      fs.writeFileSync(BINARY, data);
      console.log('\n✅ Binary patched successfully!');
      console.log('   Run: freebuff');
      console.log('   To restore: node bypass/patch-freebuff-linux.js restore');

      const newStat = fs.statSync(BINARY);
      console.log(`   File size: ${newStat.size} bytes`);
    } catch (e) {
      console.error(`\n❌ Failed to write: ${e.message}`);
      console.log('   Binary might be in use. Close Freebuff first.');
      console.log('   Try: pkill freebuff');
      process.exit(1);
    }
  } else {
    console.log('\n❌ No patches applied');
    console.log('   Binary might already be patched, or no "limited" strings found');
  }

  console.log('');
}

main();
