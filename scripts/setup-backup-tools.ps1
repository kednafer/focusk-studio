#!/usr/bin/env pwsh
<#
.SYNOPSIS
  Instala as ferramentas de backup (pg_dump/psql) sem precisar de administrador.

.DESCRIPTION
  Baixa o pacote oficial de binários do PostgreSQL (somente ferramentas de
  linha de comando, sem servidor) e extrai em:
    %LOCALAPPDATA%\focusk-tools\pgsql\bin

  Em seguida adiciona essa pasta ao PATH do usuário. Depois disso, os scripts
  `scripts/backup.ps1` e comandos `pg_dump`/`psql` funcionam em terminais novos.

.EXAMPLE
  ./scripts/setup-backup-tools.ps1

.NOTES
  - Não requer administrador.
  - Baixa ~315 MB (uma vez).
  - Se o pg_dump já estiver no PATH, não faz nada.
#>

param(
  [string]$Version = "17.6-1",
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA "focusk-tools")
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$existing = Get-Command pg_dump -ErrorAction SilentlyContinue
if ($existing) {
  Write-Host "pg_dump já está disponível: $($existing.Source)" -ForegroundColor Green
  & pg_dump --version
  return
}

$portable = Join-Path $InstallDir "pgsql\bin\pg_dump.exe"
if (Test-Path $portable) {
  Write-Host "pg_dump portátil já instalado em: $(Split-Path $portable)" -ForegroundColor Green
} else {
  $url = "https://get.enterprisedb.com/postgresql/postgresql-$Version-windows-x64-binaries.zip"
  $zip = Join-Path $env:TEMP "focusk-pg-binaries.zip"

  Write-Host "Baixando PostgreSQL $Version (somente ferramentas)..." -ForegroundColor Cyan
  Write-Host "  $url"
  curl.exe -L -s -o $zip $url
  if (-not (Test-Path $zip)) { throw "Falha no download do PostgreSQL." }

  $sizeMb = [math]::Round((Get-Item $zip).Length / 1MB, 1)
  Write-Host "Baixado: $sizeMb MB. Extraindo..." -ForegroundColor Cyan

  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  Expand-Archive -Path $zip -DestinationPath $InstallDir -Force
  Remove-Item $zip -Force
}

$bin = Join-Path $InstallDir "pgsql\bin"
if (-not (Test-Path (Join-Path $bin "pg_dump.exe"))) {
  throw "pg_dump.exe não encontrado após a extração em $bin"
}

# Adiciona ao PATH do usuário (persistente) e à sessão atual
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath -notlike "*$bin*") {
  [Environment]::SetEnvironmentVariable("Path", ($userPath.TrimEnd(";") + ";" + $bin), "User")
  Write-Host "PATH do usuário atualizado." -ForegroundColor Green
} else {
  Write-Host "PATH do usuário já continha a pasta." -ForegroundColor Green
}
$env:Path = "$bin;$env:Path"

Write-Host ""
Write-Host "Instalação concluída:" -ForegroundColor Green
& (Join-Path $bin "pg_dump.exe") --version
& (Join-Path $bin "psql.exe") --version
Write-Host ""
Write-Host "Abra um terminal novo para o PATH valer em toda a sessão." -ForegroundColor Yellow
Write-Host "Próximo passo: preencha DATABASE_URL no .env e rode ./scripts/backup.ps1" -ForegroundColor Yellow
