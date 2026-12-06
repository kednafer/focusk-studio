# Setup inicial — FOCUSK STUDIO
# Execute este script no PowerShell na raiz do projeto (focusk-studio/).
#
# O que ele faz:
#   1. Verifica dependências (Node, npm)
#   2. Instala dependências (npm install)
#   3. Copia .env se não existir
#   4. Aplica migrations do Supabase (se supabase CLI estiver disponível)
#   5. Inicia o servidor de desenvolvimento
#
# O que NÃO faz (precisa de você):
#   - Criar conta no Supabase
#   - Preencher credenciais reais no .env
#   - Registrar domínio
#   - Salvar a logo oficial

$ErrorActionPreference = "Stop"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  FOCUSK STUDIO — Setup inicial" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 1. Verifica Node.js
if (!(Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "ERRO: Node.js não encontrado. Instale em https://nodejs.org/" -ForegroundColor Red
    exit 1
}
Write-Host "Node.js: $(node --version)" -ForegroundColor Green

# 2. Instala dependências
Write-Host "`nInstalando dependências (npm install)..." -ForegroundColor Yellow
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERRO: falha ao instalar dependências." -ForegroundColor Red
    exit 1
}
Write-Host "Dependências instaladas." -ForegroundColor Green

# 3. Garante .env
if (-not (Test-Path ".env")) {
    Write-Host "`nCriando .env a partir de .env.example..." -ForegroundColor Yellow
    Copy-Item .env.example .env
    Write-Host "Arquivo .env criado. Edite-o com suas credenciais do Supabase." -ForegroundColor Yellow
} else {
    Write-Host "`nArquivo .env já existe." -ForegroundColor Green
}

# 4. Instruções para Supabase
Write-Host @"

========================================
PRÓXIMOS PASSOS (você precisa fazer):
========================================

1. SALVE A LOGO OFICIAL:
   Copie a imagem da logo FOCUSK para:
     public/brand/logo-focusk.png
   (ou logo-focusk.svg)
   Enquanto não existir, o site mostra um wordmark provisório.

2. CRIE CONTA NO SUPABASE:
   Acesse https://supabase.com, crie um projeto e copie:
     - Project URL  → NEXT_PUBLIC_SUPABASE_URL
     - Anon key     → NEXT_PUBLIC_SUPABASE_ANON_KEY
     - Service role → SUPABASE_SERVICE_ROLE_KEY
   Cole esses valores no arquivo .env (na raiz do projeto).

3. APLIQUE AS MIGRATIONS (quando tiver o projeto Supabase):
   npx supabase link --project-ref <seu-ref>
   npm run db:migrate
   npm run db:reset          # aplica migrations + seed fictício

4. PROMOVA SUA CONTA COMO ADMINISTRADORA:
   Após fazer login com sua conta, rode:
     npx tsx scripts/promote-admin.ts
   (não crie admin por cadastro público)

5. RODA O SITE:
   npm run dev
   http://localhost:3000

========================================
"@
