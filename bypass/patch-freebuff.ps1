# Freebuff Binary Patcher (PowerShell)
# Mencari dan mempatch string "limited" di binary agar selalu fallback ke "full" access
#
# Cara pakai:
#   powershell -ExecutionPolicy Bypass -File bypass/patch-freebuff.ps1
#   powershell -ExecutionPolicy Bypass -File bypass/patch-freebuff.ps1 -Restore

param(
    [string]$BinaryPath = "$env:USERPROFILE\.config\manicode\freebuff.exe",
    [switch]$Restore
)

$BackupPath = "$BinaryPath.backup"

# Backup dulu
if (-not (Test-Path $BackupPath)) {
    Write-Host "📦 Creating backup..." -ForegroundColor Yellow
    Copy-Item $BinaryPath $BackupPath
    Write-Host "✅ Backup created: $BackupPath" -ForegroundColor Green
}

if ($Restore) {
    if (Test-Path $BackupPath) {
        Copy-Item $BackupPath $BinaryPath -Force
        Write-Host "✅ Restored from backup!" -ForegroundColor Green
        return
    }
    Write-Host "❌ No backup found!" -ForegroundColor Red
    return
}

Write-Host "🔍 Loading binary..." -ForegroundColor Cyan
$bytes = [System.IO.File]::ReadAllBytes($BinaryPath)
$content = [System.Text.Encoding]::ASCII.GetString($bytes)

Write-Host "🔍 Searching for 'limited' in binary..." -ForegroundColor Cyan

# Get all occurrences with context
$matches = [regex]::Matches($content, '.{0,40}limited.{0,40}')
Write-Host "Total occurrences of 'limited': $($matches.Count)" -ForegroundColor Yellow

$i = 0
foreach ($m in $matches) {
    $i++
    $ctx = $m.Value -replace "`0", "." -replace "`n", " "
    if ($ctx -match 'access[tT]ier|tier|full|model') {
        Write-Host ""
        Write-Host "--- Match $i (access/model related) ---" -ForegroundColor Green
        Write-Host "  Offset: $($m.Index)"
        Write-Host "  Context: ...$ctx..."
    }
}

Write-Host ""
Write-Host "=== ALTERNATIF LEBIH MUDAH ===" -ForegroundColor Cyan
Write-Host "1. Install ProtonVPN (free) - https://protonvpn.com" -ForegroundColor White
Write-Host "   Connect ke Netherlands -> Freebuff pikir kamu di EU" -ForegroundColor White
Write-Host "2. Atau jalankan MITM proxy:" -ForegroundColor White
Write-Host "   node bypass/mitm-proxy.js" -ForegroundColor Gray
Write-Host "   HTTPS_PROXY=http://localhost:8888 freebuff" -ForegroundColor Gray
