#!/usr/bin/env pwsh
<#
.SYNOPSIS
  Backup do banco do FOCUSK STUDIO (Supabase Postgres) em formato comprimido.

.DESCRIPTION
  Gera um dump completo (schema + dados) em `backups/` com data/hora no nome.
  Requer `pg_dump` no PATH (Postgres 15+). A connection string vem de
  DATABASE_URL (variável de ambiente) ou do arquivo `.env` na raiz.

.EXAMPLE
  # com DATABASE_URL definida no ambiente
  ./scripts/backup.ps1

.EXAMPLE
  # passando a URL do Supabase (Project Settings > Database > Connection string > URI)
  ./scripts/backup.ps1 -DatabaseUrl "postgresql://postgres.xxxx:SENHA@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"

.NOTES
  - O dump contém dados reais de clientes: material CONFIDENCIAL.
  - Nunca commitar `backups/` (já está no .gitignore).
  - Guarde uma cópia fora do Supabase (disco criptografado / nuvem com versionamento).
#>

param(
  [string]$DatabaseUrl = $env:DATABASE_URL,
  [string]$OutDir = "backups",
  [int]$KeepDays = 30
)

$ErrorActionPreference = "Stop"

function Get-EnvFileValue([string]$name) {
  $envPath = Join-Path (Get-Location) ".env"
  if (-not (Test-Path $envPath)) { return $null }
  foreach ($line in Get-Content $envPath) {
    $t = $line.Trim()
    if (-not $t -or $t.StartsWith("#")) { continue }
    $eq = $t.IndexOf("=")
    if ($eq -lt 0) { continue }
    if ($t.Substring(0, $eq).Trim() -eq $name) {
      return $t.Substring($eq + 1).Trim().Trim('"').Trim("'")
    }
  }
  return $null
}

if (-not $DatabaseUrl) { $DatabaseUrl = Get-EnvFileValue "DATABASE_URL" }
if (-not $DatabaseUrl) {
  throw "DATABASE_URL ausente. Passe -DatabaseUrl ou defina no ambiente/.env (Project Settings > Database > Connection string > URI)."
}

# Localiza pg_dump: primeiro no PATH, depois na instalação portátil local
# (C:\Users\<voce>\AppData\Local\focusk-tools\pgsql\bin), instalada neste projeto.
$pgDump = (Get-Command pg_dump -ErrorAction SilentlyContinue).Source
if (-not $pgDump) {
  $portable = Join-Path $env:LOCALAPPDATA "focusk-tools\pgsql\bin\pg_dump.exe"
  if (Test-Path $portable) {
    $pgDump = $portable
    $env:Path = "$(Split-Path $portable);$env:Path"
  }
}
if (-not $pgDump) {
  throw "pg_dump não encontrado. Instale o PostgreSQL client (winget install PostgreSQL.PostgreSQL) ou rode o instalador portátil do projeto (AppData\Local\focusk-tools) e reabra o terminal."
}

if (-not (Test-Path $OutDir)) { New-Item -ItemType Directory -Path $OutDir | Out-Null }

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$file = Join-Path $OutDir "focusk-$stamp.dump"

Write-Host "Gerando backup do banco..." -ForegroundColor Cyan
& $pgDump --dbname $DatabaseUrl --no-owner --no-privileges --format=custom --file $file
if ($LASTEXITCODE -ne 0) { throw "pg_dump falhou (código $LASTEXITCODE)." }

$sizeMb = [math]::Round((Get-Item $file).Length / 1MB, 2)
Write-Host "OK: $file ($sizeMb MB)" -ForegroundColor Green

# Retenção local
$limit = (Get-Date).AddDays(-$KeepDays)
Get-ChildItem $OutDir -Filter "focusk-*.dump" |
  Where-Object { $_.LastWriteTime -lt $limit } |
  ForEach-Object {
    Remove-Item $_.FullName -Force
    Write-Host "Removido (retenção $KeepDays dias): $($_.Name)"
  }

Write-Host ""
Write-Host "Restaurar (em banco descartável):" -ForegroundColor Yellow
Write-Host "  pg_restore --dbname `"`$DATABASE_URL`" --no-owner --no-privileges `"$file`""
Write-Host ""
Write-Host "Lembre-se: copie o arquivo para fora do Supabase (backup 3-2-1)." -ForegroundColor Yellow
