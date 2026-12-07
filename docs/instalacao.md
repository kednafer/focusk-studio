# Instalação

Guia para rodar o FOCUSK STUDIO localmente. Nada aqui assume que serviços de nuvem já existem: cada etapa que depende de cadastro externo está marcada como **pendente**.

## Pré-requisitos

| Requisito | Versão | Observação |
| --- | --- | --- |
| Node.js | **>= 20.9.0** (declarada em `package.json` → `engines`) | Use LTS atual |
| npm | incluso com o Node | ou pnpm/yarn, se preferir |
| Git | qualquer versão estável | clonagem e versionamento |
| Docker | **não** necessário | o Supabase local via CLI é opcional |

## 1. Clonagem e dependências

```powershell
git clone <url-do-repositorio> focusk-studio
cd focusk-studio
npm install
```

## 2. Variáveis de ambiente

```powershell
Copy-Item .env.example .env
```

O `.env.example` contém **apenas nomes de variáveis e valores fictícios** de demonstração. Substitua pelos valores reais conforme [`configuracao.md`](configuracao.md). Enquanto o Supabase não estiver configurado, o portfólio público roda com conteúdo fictício de demonstração (`src/lib/data/portfolio.ts`) — comportamento intencional e honesto.

## 3. Banco de dados (pendente até criar conta Supabase)

> **Estado: pendente.** Requer criar uma conta e um projeto no Supabase (cadastro externo — [matriz de implantação](matriz-implantacao.md)).

Com o projeto criado e autenticado:

```powershell
npx supabase login
npx supabase link --project-ref <ref-do-projeto>
npm run db:migrate      # supabase db push — aplica migrations pendentes
```

Arquivos em `supabase/migrations/`:

| Arquivo | Conteúdo |
| --- | --- |
| `0001_init.sql` | 16 tabelas, índices, gatilhos, `updated_at` |
| `0002_rls.sql` | Row Level Security, funções `is_admin()` / `current_client_id()`, gatilhos de auditoria, perfil com papel sempre `client` |
| `0003_storage.sql` | buckets `portfolio` (público), `brand` (público), `client-files` (privado) |
| `0004_seed_demo.sql` | seed com clientes/projetos/arquivos **fictícios** |
| `0005_security_hardening.sql` | permissões por coluna, guarda contra elevação de papel, `audit_logs` *append-only* |
| `0006_setup_completo.sql` | instalação consolidada (schema + RLS + funções + seed opcional) para o SQL Editor |
| `0007_fix_profile_guard.sql` | permite `service_role`/migrações na guarda de `profiles` |
| `0008_any_file_upload.sql` | remove restrições de tipo e tamanho do bucket `client-files` (aceita qualquer arquivo) |
| `0009_project_gallery.sql` | galeria visual dos projetos (`project_images`) + capa no portfólio público |

`npm run db:reset` aplica tudo do zero (apaga dados locais do projeto — use com cuidado).

## 4. Servidor de desenvolvimento

```powershell
npm run dev
# http://localhost:3000
```

## 5. Checagens obrigatórias antes de commitar

```powershell
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm run build       # build de produção — detecta erros de rota e servidor
```

## 6. Script operacional: promover administradora

Conta admin **nunca** é criada por cadastro público. Após existir um usuário cadastrado normalmente:

```powershell
npx tsx scripts/promote-admin.ts
```

Confirmação interativa é obrigatória. Detalhes em [`scripts/README.md`](../scripts/README.md).

## Solução de problemas

| Problema | Causa provável | Solução |
| --- | --- | --- |
| `Supabase não configurado` ao acessar rotas que usam banco | faltam `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | preencher `.env` (ver `configuracao.md`) |
| `npm run dev` falha na porta 3000 | porta ocupada | `npm run dev -- -p 3001` ou fechar o processo |
| Erro de migração no `db:migrate` | CLI não autenticada ou `project-ref` errado | `npx supabase login` e `npx supabase link` novamente |
| Build falha por tipo em rota API | mudança em `src/lib/types.ts` sem atualizar handler | rodar `npm run typecheck` |
