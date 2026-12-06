# Deploy Fácil — FOCUSK STUDIO
# Execute este script no PowerShell na pasta do projeto.
# Ele sobe o código para o GitHub e mostra o próximo passo.

$ErrorActionPreference = "Continue"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  FOCUSK STUDIO — Deploy Fácil" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 1. Verifica se está na pasta certa
if (-not (Test-Path "package.json")) {
    Write-Host "ERRO: Rode este script dentro da pasta focusk-studio" -ForegroundColor Red
    exit 1
}

Write-Host "`nVerificando Git..." -ForegroundColor Yellow

# 2. Verifica se já tem remote
$remote = git remote -v 2>$null
if (-not $remote) {
    $usuario = Read-Host "Digite seu usuário do GitHub"
    if ($usuario) {
        Write-Host "Adicionando remote origin..." -ForegroundColor Yellow
        git remote add origin "https://github.com/$usuario/focusk-studio.git"
    } else {
        Write-Host "Pulando remote. Você pode adicionar depois com:" -ForegroundColor Yellow
        Write-Host "  git remote add origin https://github.com/SEU-USUARIO/focusk-studio.git" -ForegroundColor Gray
    }
}

# 3. Garante branch main
Write-Host "`nConfigurando branch main..." -ForegroundColor Yellow
git branch -M main 2>$null

# 4. Commit se houver mudanças
$status = git status --short 2>$null
if ($status) {
    Write-Host "`nFazendo commit das mudanças..." -ForegroundColor Yellow
    git add -A
    git commit -m "deploy: preparando para Vercel" 2>$null
}

# 5. Push
Write-Host "`nEnviando para o GitHub..." -ForegroundColor Yellow
$result = git push -u origin main 2>&1
Write-Host $result

if ($LASTEXITCODE -eq 0) {
    Write-Host @"

========================================
SUCESSO! Código subido para o GitHub.
========================================

PROXIMO PASSO (1 minuto):

1. Acesse https://vercel.com
2. Faça login com o GitHub
3. Clique em "Add New Project"
4. Importe o repositório "focusk-studio"
5. Clique em "Deploy"

Seu site ficara no ar em um endereço tipo:
  https://focusk-studio-xyz.vercel.app

========================================

Sem cartao, sem pagamento, sem dominio proprio necessario.

"@ -ForegroundColor Green
} else {
    Write-Host @"

O push falhou ou voce nao configurou o GitHub.

Tente manualmente:
  1. Crie o repositorio em https://github.com/new (nome: focusk-studio)
  2. Rode:
     git remote add origin https://github.com/SEU-USUARIO/focusk-studio.git
     git branch -M main
     git push -u origin main

"@ -ForegroundColor Yellow
}
