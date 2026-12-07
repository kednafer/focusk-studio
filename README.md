# FOCUSK STUDIO

Site institucional com portfólio público, área de cliente privada, painel administrativo e agente de IA — construído em **Next.js 16 (App Router) + Supabase (Postgres, Auth, Storage, RLS) + zod**.

> **Honestidade como regra de trabalho:** nada neste repositório afirma que um serviço está no ar, configurado ou testado se isso não for verdade. Integrações que dependem de cadastro, credencial ou decisão comercial aparecem como **pendente** na [matriz de implantação](docs/matriz-implantacao.md). Pagamentos estão **DESATIVADOS** (`PAYMENTS_ENABLED=false`).

---

## O que é o projeto

O FOCUSK STUDIO é um estúdio de design/branding. O sistema serve três públicos:

| Área | Quem entra | O que faz |
| --- | --- | --- |
| Portfólio público (`/`, `/portfolio`) | Visitante | Vê projetos publicados pelo painel |
| Área do cliente (`/cliente`) | Cliente logado | Vê os próprios projetos, pastas e arquivos liberados, aprova entregas |
| Painel administrativo (`/admin`) | Administradora | Gerencia clientes, projetos, pastas, arquivos, aprovações e o agente de IA |

---

## O que está pronto (verificado no código)

- **Portfólio público**: `/`, `/portfolio`, `/portfolio/[slug]` com leitura do banco (`published = true`) e fallback honesto para conteúdo fictício quando não há Supabase configurado (`src/lib/data/portfolio.ts`).
- **Autenticação**: login e-mail/senha, recuperação e redefinição de senha via Supabase Auth (`src/components/auth/auth-forms.tsx`).
- **Proteção de rotas**: `src/proxy.ts` bloqueia `/admin` (somente `admin`) e `/cliente` (`client` ou `admin`) antes de qualquer render — primeira barreira, complementar ao RLS.
- **API pública**: `POST /api/contact`, `GET /api/health`, `POST /api/auth/logout` (validação zod, rate limit por IP, auditoria quando há banco, logs sanitizados).
- **Área do cliente** (`/cliente/**`): visão geral com indicadores reais, projetos do cliente logado, arquivos liberados com filtros/busca, aprovações com comentário e contato. Download somente por URL assinada de curta duração emitida após revalidação no banco (`src/app/api/client/**`).
- **Painel administrativo** (`/admin/**`): visão geral, clientes, projetos, categorias, arquivos (upload, nova versão, liberação, exclusão), aprovações, auditoria e integrações — com CRUD via `/api/admin/**` (`requireAdminApi`, zod, rate limit, auditoria em toda mutação).
- **Agente de IA privado** (`/admin/agente`): chat com histórico persistido e painel de ações propostas. Leituras executam direto; mutações viram proposta (`proposed`) com resumo completo (cliente, projeto, pasta, arquivo, nome, descrição, categoria, versão, visibilidade) e **só executam após confirmação explícita** pelo backend autenticado — o resultado só é exibido depois da confirmação do sistema. Sem chave de IA, a tela explica a configuração e **não simula respostas** (`src/lib/agent/**`, `/api/agent/**`).
- **Pagamentos (DESATIVADO)**: módulo de checkout + webhook com validação de assinatura e idempotência integrados, mas `PAYMENTS_ENABLED=false` — nenhuma cobrança é criada ([`docs/pagamentos.md`](docs/pagamentos.md)).
- **Camada de API**: `src/lib/api.ts` (`ok/fail/parseBody/rateLimit/audit/log/sanitize`).
- **Banco de dados**: `supabase/migrations/0001_init.sql` com 16 tabelas (clientes, perfis, projetos, pastas, arquivos, versões, aprovações, auditoria, agente, pedidos, assinaturas, eventos de webhook, notificações).
- **RLS**: `0002_rls.sql` — todas as tabelas com Row Level Security, funções `is_admin()` e `current_client_id()`, gatilhos de auditoria, criação de perfil com papel **sempre `client`** (nunca `admin` por cadastro público).
- **Storage**: `0003_storage.sql` — buckets `portfolio` (público), `brand` (público) e `client-files` (privado, só admin; cliente recebe URL assinada da API).
- **Seed de demonstração**: `0004_seed_demo.sql` com clientes/projetos/arquivos **fictícios**.
- **Reforço de segurança**: `0005_security_hardening.sql` — permissões por coluna, guarda que impede elevação de privilégio (papel/cliente/status/e-mail) pelo usuário autenticado, `audit_logs` *append-only*.
- **Configuração honesta**: `src/lib/env.ts` → `configStatus()` lista o que está configurado e o que falta, por integração, sem mascarar ausências.
- **Headers de segurança** em `next.config.ts` (X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, `Cache-Control: no-store` em `/api/*`).
- **Script de promoção de admin**: `scripts/promote-admin.ts` (confirmação interativa; nunca cria conta por cadastro público).

## O que falta (pendências)

| Pendência | Responsável | Status |
| --- | --- | --- |
| Conta Supabase criada e migrations aplicadas em nuvem (destrava login, área do cliente, painel e agente em tempo de execução) | Administradora + equipe | pendente |
| Chave do provedor de IA (`AI_PROVIDER`/`AI_API_KEY`/`AI_MODEL`) + teste real do agente | Administradora | pendente — aguardando aprovação de orçamento |
| Logo oficial em `public/brand/logo-focusk.png` (hoje: wordmark provisório sinalizado) | Administradora | pendente |
| Conta de deploy (Vercel/Render/Railway/Fly.io) e domínio próprio | Administradora | aguardando aprovação |
| E-mail transacional (ex.: Resend) + SPF/DKIM/DMARC | Administradora | pendente |
| Gateway de pagamento, checkout, cobranças e assinaturas | Administradora | aguardando aprovação — **DESATIVADO** |
| Monitoramento de erros (ex.: Sentry) | Administradora | pendente |
| Backup automático do banco e dos arquivos + teste de recuperação | Equipe | pendente |
| Repositório GitHub privado e CI sem segredos | Equipe | pendente |

Detalhamento completo em [`docs/infraestrutura.md`](docs/infraestrutura.md) e [`docs/matriz-implantacao.md`](docs/matriz-implantacao.md).

---

## Como rodar local

Pré-requisitos: **Node.js 20.9+** e **Git**. Docker **não** é necessário.

```powershell
# 1. Dependências
npm install

# 2. Variáveis de ambiente (valores fictícios no exemplo)
Copy-Item .env.example .env

# 3. (Opcional, enquanto não há projeto Supabase) o site roda em modo demonstração
npm run dev
# abra http://localhost:3000

# 4. Com banco configurado (ver docs/instalacao.md)
npx supabase link --project-ref <ref-do-projeto>
npm run db:migrate
npm run db:reset          # aplica migrations + seed de demonstração

# 5. Checagens
npm run typecheck
npm run lint
npm run build
```

Guia passo a passo: [`docs/instalacao.md`](docs/instalacao.md).

---

## Estrutura de pastas

```
focusk-studio/
├─ .env.example          # nomes e valores FICTÍCIOS de variáveis
├─ docs/                 # documentação completa (em pt-BR)
├─ scripts/              # scripts operacionais (ex.: promote-admin.ts)
├─ supabase/
│  └─ migrations/        # 0001_init · 0002_rls · 0003_storage · 0004_seed_demo · 0005_security_hardening · 0006_setup_completo · 0007_fix_profile_guard · 0008_any_file_upload · 0009_project_gallery
└─ src/
   ├─ proxy.ts           # proxy do Next 16: renova sessão e protege /admin e /cliente
   ├─ app/
   │  ├─ page.tsx        # home
   │  ├─ portfolio/      # portfólio público
   │  ├─ (auth)/         # login, recuperar-senha, redefinir-senha
   │  └─ api/            # contact, health, auth/logout, client, admin, agent, payments (desativado)
   ├─ components/        # UI (brand, home, auth, portfolio, motion)
   └─ lib/
      ├─ env.ts          # leitura tipada + configStatus()
      ├─ api.ts          # respostas, validação, rate limit, auditoria, logs
      ├─ auth.ts         # getSession, requireAdmin, requireClient (+ versões API)
      ├─ email.ts        # e-mail transacional (resend | console | off)
      ├─ types.ts        # tipos que espelham as migrations
      ├─ supabase/       # browser · server · admin (service_role) · status
      ├─ data/           # leitura do portfólio
      └─ content/        # conteúdo fictício de demonstração
```

---

## Documentação

| Arquivo | Assunto |
| --- | --- |
| [`docs/instalacao.md`](docs/instalacao.md) | Pré-requisitos, clonagem, migrations, seed, dev e build |
| [`docs/configuracao.md`](docs/configuracao.md) | Cada variável de ambiente: origem, uso, exemplo fictício, o que falta |
| [`docs/arquitetura.md`](docs/arquitetura.md) | Camadas, modelo de dados, autenticação, RBAC, por que autorização no banco **e** na API |
| [`docs/api.md`](docs/api.md) | Endpoints, corpos, respostas e códigos de erro |
| [`docs/infraestrutura.md`](docs/infraestrutura.md) | Os 14 componentes exigidos + regras de implementação |
| [`docs/matriz-implantacao.md`](docs/matriz-implantacao.md) | Matriz componente × estado × custo × próximo passo |
| [`docs/pagamentos.md`](docs/pagamentos.md) | Comparação de provedores (Brasil), checkout, webhook, assinaturas — **desativado** |
| [`docs/monitoramento-e-backup.md`](docs/monitoramento-e-backup.md) | Logs, health check, métricas, alertas, backup e restauração |
| [`docs/seguranca.md`](docs/seguranca.md) | Estado de segurança, 2FA, rotação de chaves, verificação de RLS e resposta a incidentes |
| [`docs/agente-ia.md`](docs/agente-ia.md) | Provedor de IA, ferramentas, fluxo proposta → confirmação → execução |
| [`docs/deploy.md`](docs/deploy.md) | Opções de deploy, domínio/DNS/SSL, CI, separação dev/prod |
| [`docs/recuperacao.md`](docs/recuperacao.md) | Restauração de banco/arquivos e resposta a incidentes |
| [`scripts/README.md`](scripts/README.md) | Como executar os scripts operacionais |

---

## Licença e segredos

- `.env` é ignorado pelo Git (`.gitignore`). **Nunca** cole chaves reais em `.env.example`, em commits ou na documentação.
- A `SUPABASE_SERVICE_ROLE_KEY` ignora o RLS e só pode ser lida em servidor (`src/lib/supabase/admin.ts`).
- Conta administradora **nunca** nasce de cadastro público: use `npx tsx scripts/promote-admin.ts` ([guia](scripts/README.md)).
