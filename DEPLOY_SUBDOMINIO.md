# Deploy em subdomínio grátis (Vercel)

Este guia publica o FOCUSK STUDIO em um subdomínio gratuito (ex: `focusk-studio.vercel.app`), sem pagar domínio nem hospedagem.

## Pré-requisitos

- Conta no [GitHub](https://github.com) (repositório privado ou público)
- Conta no [Vercel](https://vercel.com) (grátis — não exige cartão para o plano Hobby)
- Arquivo da logo salvo em `public/brand/logo-focusk.png`
- `.env` preenchido com `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`

> Se ainda não criou a conta Supabase ou não salvou a logo, o site roda em **modo demonstração** (avisos visíveis). Funciona, mas login/área do cliente ficam indisponíveis até configurar o Supabase.

---

## Passo 1: Subir o código para o GitHub

No terminal, dentro da pasta `focusk-studio`:

```powershell
# Criar repositório no GitHub primeiro (github.com/new)
# Nome sugerido: focusk-studio

git remote add origin https://github.com/SEU-USUARIO/focusk-studio.git
git branch -M main
git push -u origin main
```

---

## Passo 2: Conectar no Vercel

1. Acesse [vercel.com](https://vercel.com) e faça login com sua conta GitHub
2. Clique em **"Add New Project"**
3. Importe o repositório `focusk-studio`
4. Nas **Environment Variables**, adicione todas as variáveis do `.env` (exceto valores fictícios):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_SITE_URL` (deixe em branco ou preencha depois com o subdomínio)
   - `NEXT_PUBLIC_SITE_NAME=FOCUSK STUDIO`
   - `NEXT_PUBLIC_INSTAGRAM_HANDLE=@focusk.studio`
   - `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` (opcional — agente de IA)
   - `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM` (opcional — e-mail)
   - `PAYMENTS_ENABLED=false` (pagamentos permanecem desativados)
   - `SENTRY_DSN` (opcional — monitoramento)
   - `LOG_LEVEL=info`
   - `ADMIN_EMAILS` (opcional)

5. Clique em **Deploy**

O Vercel gera automaticamente um subdomínio tipo: `focusk-studio-xyz.vercel.app`

---

## Passo 3: Renomear o subdomínio (opcional)

No painel do Vercel:
1. Vá em **Project Settings → Domains**
2. Clique em **Edit** no domínio padrão
3. Altere para algo como `focusk-studio` (se estiver disponível)
4. O endereço final será: `https://focusk-studio.vercel.app`

---

## Passo 4: Após o deploy

- Acesse `https://SEU-SUBDOMINIO.vercel.app`
- Confirme que a logo oficial aparece (se salvou em `public/brand/logo-focusk.png`)
- Se configurou o Supabase, faça login e promova sua conta:
  ```powershell
  npx tsx scripts/promote-admin.ts --email=seu-email@seudominio.com
  ```
  (Executa localmente com o `.env` apontando para o Supabase em nuvem)

---

## O que é grátis e o que não é

| Item | Custo |
|---|---|
| Subdomínio `.vercel.app` | **Grátis** |
| Hospedagem Vercel Hobby | **Grátis** (100 GB transferência, 1M invocações/mês) |
| Domínio próprio `.com.br` | Pago (Registro.br ~R$ 40/ano) — só com sua aprovação |
| Supabase Free | Grátis (500 MB banco, 1 GB storage) |
| Pagamentos | Desativados (`PAYMENTS_ENABLED=false`) |

---

## Se preferir Netlify

O código também funciona no Netlify com subdomínio `.netlify.app`. O processo é semelhante: conectar o GitHub, adicionar as mesmas variáveis de ambiente e fazer o deploy. O `vercel.json` é ignorado na Netlify, mas os headers de segurança já estão no `next.config.ts`.

---

## Atenção

- **Não registre domínio próprio sem me avisar** — gera cobrança real
- **Não ative pagamentos sem me avisar** — `PAYMENTS_ENABLED=false` permanece até você decidir
- O `.env` nunca fica no GitHub (está no `.gitignore`); preencha as variáveis direto no painel da Vercel
