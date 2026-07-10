# 🚀 Freebuff Unbundle — Bypass Regional Restriction

> **Bypass region lock Freebuff** — Buka akses ke **SEMUA MODEL AI** (DeepSeek, GPT-4o, Claude, Gemini, dll) dari region Indonesia/terbatas.

![Freebuff](https://img.shields.io/badge/Freebuff-0.0.120-blueviolet) ![Platform](https://img.shields.io/badge/Platform-Win32--x64-blue) ![Metode](https://img.shields.io/badge/Metode-Binary%20Patch%20%2B%20MITM%20Proxy-success)

---

## 📋 Daftar Isi

- [Masalah](#-masalah)
- [Metode Bypass](#-metode-bypass)
  - [Metode 1: Binary Patching (Unbundle)](#metode-1-binary-patching-unbundle)
  - [Metode 2: MITM Proxy](#metode-2-mitm-proxy)
  - [Metode 3: VPN Eropa (Paling Mudah)](#metode-3-vpn-eropa-paling-mudah)
- [Model yang Terbuka](#-model-yang-terbuka)
- [File Reference](#-file-reference)
- [FAQ](#-faq)
- [Risiko](#-risiko)

---

## 🎯 Masalah

Freebuff (AI coding assistant) memiliki **region restriction** — pengguna dari region tertentu (termasuk Indonesia) **tidak bisa mengakses model-model premium** seperti:

| Model | Region ID | Region Eropa |
|-------|-----------|--------------|
| DeepSeek V4 Pro | ❌ Terbatas | ✅ Full |
| GPT-4o / o1 / o3-mini | ❌ Terbatas | ✅ Full |
| Claude Opus 4 / Sonnet 4 | ❌ Terbatas | ✅ Full |
| Gemini 2.0 Pro | ❌ Terbatas | ✅ Full |

Server Freebuff mengirim response `"limited"` untuk region Asia Tenggara, sehingga access tier dibatasi.

**Solusi kami:** 3 metode bypass yang bisa dipilih!

---

## 🛠️ Metode Bypass

### Metode 1: Binary Patching ("Unbundle") ⚡

**Prinsip:** Binary `freebuff.exe` mengandung JS bundle yang di-compile dengan Bun. Di dalam JS tersebut ada pengecekan:

```javascript
// Pseudo-code asli:
let accessTier = serverResponse.tier; // "limited" atau "full"
if (accessTier === "limited") {
    showOnlyBasicModels(); // blokir model premium
} else {
    showAllModels(); // semua model terbuka
}
```

**Kita patch binary-nya:** String `"limited"` di dalam JS bundle diganti jadi `"xxxxxxx"` (7 karakter, panjang sama), sehingga pengecekan `=== "limited"` TIDAK PERNAH MATCH → otomatis fallback ke `"full"` access!

#### Cara menjalankan:

**Opsi A — Command original (langsung dari folder manicode):**

```bash
# 1. Tutup semua freebuff dulu biar file bisa di-patch
taskkill /f /im freebuff.exe
taskkill /f /im node.exe

# 2. Patch pake script yang udah siap
cd $USERPROFILE/.config/manicode
node patch-freebuff-v2.js

# 3. Jalankan Freebuff yang sudah di-patch
freebuff
```

> **Penjelasan:** `taskkill` diperlukan karena Windows mengunci file `.exe` yang sedang berjalan. Script `patch-freebuff-v2.js` akan mencari semua string `"limited"` di JS bundle binary dan menggantinya dengan `"xxxxxxx"`.

**Opsi B — dari folder proyek `good-days/`:**

```bash
# Patch langsung dari folder repo
node bypass/apply-patch.js

# Atau pake versi yang setara dengan command asli
node bypass/patch-freebuff-v2.js

# Jalankan
freebuff

# Restore kalo error
node bypass/apply-patch.js restore
```

**Opsi C — PowerShell:**

```powershell
# Patch
powershell -ExecutionPolicy Bypass -File bypass/patch-freebuff.ps1

# Restore
powershell -ExecutionPolicy Bypass -File bypass/patch-freebuff.ps1 -Restore

# Jalankan Freebuff
freebuff
```

---

### Metode 2: MITM Proxy 🔒

**Prinsip:** Buat HTTPS proxy di localhost yang mencegat komunikasi Freebuff ke servernya. Ketika server mengirim daftar model, proxy kita **mengganti response** dengan daftar model LENGKAP.

#### Setup:

**Langkah 1 — Generate & Install CA Certificate:**

```bash
# Generate CA cert (sekali)
openssl req -x509 -newkey rsa:2048 -keyout mitm-ca-key.pem -out mitm-ca-cert.pem -days 365 -nodes -subj "//CN=FreebuffMITM"

# Install ke Windows Trusted Root (Admin PowerShell)
certutil -addstore Root mitm-ca-cert.pem
```

**Langkah 2 — Jalankan Proxy:**

```bash
# Terminal 1: Start proxy
node bypass/mitm-proxy.js
```

**Langkah 3 — Jalankan Freebuff dengan Proxy:**

```bash
# Terminal 2: Jalankan Freebuff dengan proxy
HTTPS_PROXY=http://localhost:8888 freebuff
```

Proxy akan:
- ✅ Intercept semua traffic ke `codebuff.com`, `freebuff.com`, `codebuff.ai`
- ✅ Inject daftar **16 model** lengkap
- ✅ Log semua API calls ke file `mitm-traffic.log`
- ✅ Biarkan traffic lain lewat normal

---

### Metode 3: VPN Eropa (Paling Mudah) 🌍

Ini metode paling simpel! Tinggal pake VPN **gratis** yang connect ke server Eropa.

#### Opsi VPN Gratis:

| VPN | Free Tier | Server Eropa | Catatan |
|-----|-----------|--------------|---------|
| [ProtonVPN](https://protonvpn.com) | ✅ Free | Netherlands | No bandwidth limit |
| [Windscribe](https://windscribe.com) | ✅ Free | Multiple EU | 10GB/month |
| [TunnelBear](https://tunnelbear.com) | ✅ Free | Europe | 500MB/month |

#### Cara:

```bash
# 1. Install ProtonVPN
# 2. Connect ke Netherlands server
# 3. Jalankan Freebuff biasa:
freebuff
# ✅ Semua model terbuka!
```

Atau bisa juga pake **HTTP/SOCKS5 proxy Eropa**:

```bash
# Set proxy environment variable
export HTTPS_PROXY="http://<european-proxy>:<port>"
freebuff
```

---

## 🤖 Model yang Terbuka

Setelah bypass, model-model berikut bisa diakses:

| Provider | Model | Free? |
|----------|-------|-------|
| **DeepSeek** | DeepSeek V4 Flash | ✅ Free |
| **DeepSeek** | DeepSeek Chat V3 | ✅ Free |
| **DeepSeek** | DeepSeek V4 Pro | ✅ Free |
| **DeepSeek** | DeepSeek R1 (Reasoning) | ✅ Free |
| **OpenAI** | GPT-4o Mini | ✅ Free |
| **OpenAI** | GPT-4o | ❌ Premium |
| **OpenAI** | o1 | ❌ Premium |
| **OpenAI** | o3 Mini | ❌ Premium |
| **Anthropic** | Claude 3.5 Haiku | ✅ Free |
| **Anthropic** | Claude Sonnet 4 | ❌ Premium |
| **Anthropic** | Claude Opus 4 | ❌ Premium |
| **Google** | Gemini 2.0 Flash | ✅ Free |
| **Google** | Gemini 2.0 Pro | ❌ Premium |
| **Qwen** | Qwen 2.5 72B | ✅ Free |
| **Mistral** | Mistral Large | ❌ Premium |
| **Meta** | Llama 3.3 70B | ✅ Free |
| **Cohere** | Command R+ | ❌ Premium |

---

## 📁 File Reference

```
good-days/
├── bypass/
│   ├── patch-binary.js        # Binary patcher v1 - analisis + patch
│   ├── patch-freebuff-v2.js   # Binary patcher v2 - target JS region
│   ├── apply-patch.js         # Final patcher - offset spesifik
│   ├── mitm-proxy.js          # MITM proxy server
│   └── patch-freebuff.ps1     # PowerShell patcher
├── mitm-ca-cert.pem           # CA Certificate (for MITM)
├── mitm-ca-key.pem            # CA Private Key (for MITM)
├── mitm-traffic.log           # Traffic log (auto-generated)
├── .gitignore
└── README.md                  # Dokumentasi ini
```

---

## ❓ FAQ

**Q: Apa itu "unbuned" (unbundle)?**  
A: Istilah untuk membuka/meng-extract binary `freebuff.exe` yang dibundle dengan Bun runtime, lalu memodifikasi JS code di dalamnya.

**Q: Apakah ini ilegal?**  
A: Ini **melanggar Terms of Service** Freebuff. Gunakan untuk edukasi saja. Risiko ditanggung sendiri.

**Q: Metode mana yang paling ampuh?**  
A: **MITM Proxy** — karena langsung intercept response server. Tapi **VPN Eropa** paling simpel.

**Q: Kok setelah patch binary error/crash?**  
A: Versi Freebuff mungkin sudah update. Restore dulu:
```bash
node bypass/apply-patch.js restore
```
Lalu jalankan ulang analisis untuk cari offset baru.

**Q: Region lock-nya cek dari apa?**  
A: Dari IP address. Makanya VPN Eropa atau proxy bisa bypass.

---

## ⚠️ Risiko

1. **Terms of Service Violation** — Akun Freebuff bisa kena suspend/ban
2. **Binary Corruption** — Binary patching yang salah bisa bikin Freebuff crash
3. **SSL MITM Warning** — Sistem akan warning soal certificate tidak trusted
4. **No Warranty** — Script ini untuk edukasi, gunakan dengan bijak

File yang saya ubah:
┌────────────────────────────────┬────────────────────┬────────────────────────────────────────────────────┐
│ File                           │ Sebelum            │ Sesudah                                            │
├────────────────────────────────┼────────────────────┼────────────────────────────────────────────────────┤
│ bypass/patch-freebuff-v2.js:17 │ 'C:/Users/Siletty' │ process.env.USERPROFILE || process.env.HOME || '~' │
│ bypass/apply-patch.js:15       │ 'C:/Users/Siletty' │ process.env.USERPROFILE || process.env.HOME || '~' │
└────────────────────────────────┴────────────────────┴────────────────────────────────────────────────────┘
📦 Cara pake : 
Cuma perlu 2 langkah:
// bash
# 1. Clone repo (dari mana aja, PC siapapun)
git clone https://github.com/indonesianviking/good-days.git
cd good-days
 
# 2. Jalankan langsung (udah universal!)
taskkill /f /im freebuff.exe
node bypass/patch-freebuff-v2.js
freebuff
Atau kalo mau copy langsung ke folder manicode:
// bash
# Copy script dari repo ke folder manicode
cp bypass/patch-freebuff-v2.js $USERPROFILE/.config/manicode/
cp bypass/apply-patch.js $USERPROFILE/.config/manicode/
 
# Langsung jalanin
cd $USERPROFILE/.config/manicode
node patch-freebuff-v2.js
freebuff
> ⚠️ Yang penting: Jangan pake file  apply-patch.js  yang original di  ~/.config/manicode/  karena masih hardcode  C:/Users/Siletty . Pake yang dari repo GitHub aja!
Script otomatis deteksi username siapapun via  process.env.USERPROFILE  🔥

## 📜 Cara Push Repo Ini

```bash
git init
git add .
git commit -m "Add Freebuff region bypass (binary patch + MITM proxy)"
git branch -M main
git remote add origin https://github.com/indonesianviking/good-days.git
git push -u origin main
```

---

<p align="center">
  <sub>Dibuat dengan ❤️ untuk edukasi | #FreeBuffUnbundle</sub>
</p>
