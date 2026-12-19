param(
  [string]$BackupRoot = (Join-Path $PSScriptRoot "..\backups"),
  [int]$KeepDays = 30
)

$ErrorActionPreference = "Stop"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Push-Location $ProjectRoot
try {
  if (-not (Get-Command supabase -ErrorAction SilentlyContinue)) {
    throw "Supabase CLI was not found. Install it and confirm 'supabase --version' works."
  }
  $stamp = Get-Date -Format "yyyyMMdd_HHmmss"
  $destination = Join-Path $BackupRoot $stamp
  New-Item -ItemType Directory -Path $destination -Force | Out-Null

  # Requires the project to be linked and its database connection credentials
  # to be configured in the local Supabase CLI environment. No secrets are stored here.
  & supabase db dump --remote --file (Join-Path $destination "schema.sql")
  if ($LASTEXITCODE -ne 0) { throw "Schema backup failed (exit code $LASTEXITCODE)." }

  & supabase db dump --remote --data-only --file (Join-Path $destination "data.sql")
  if ($LASTEXITCODE -ne 0) { throw "Data backup failed (exit code $LASTEXITCODE)." }

  & supabase db dump --remote --role-only --file (Join-Path $destination "roles.sql")
  if ($LASTEXITCODE -ne 0) { throw "Role backup failed (exit code $LASTEXITCODE)." }

  $readme = @"
SCAG Supabase backup
Created: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss zzz")
Contents: schema.sql, data.sql, roles.sql
Project root: $ProjectRoot

Keep this folder private. Database dumps may contain personal and business information.
Test restoration on a separate staging project before any production restore.
"@
  Set-Content -Path (Join-Path $destination "BACKUP-INFO.txt") -Value $readme -Encoding UTF8
  $archive = Join-Path $BackupRoot "SCAG_Backup_$stamp.zip"
  Compress-Archive -Path (Join-Path $destination "*") -DestinationPath $archive -CompressionLevel Optimal
  Write-Host "SCAG backup completed: $archive" -ForegroundColor Green

  if ($KeepDays -gt 0) {
    Get-ChildItem -Path $BackupRoot -Directory | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepDays) } | Remove-Item -Recurse -Force
    Get-ChildItem -Path $BackupRoot -File -Filter "SCAG_Backup_*.zip" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepDays) } | Remove-Item -Force
  }
} finally {
  Pop-Location
}
