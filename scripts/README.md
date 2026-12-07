# Scripts operacionais

Scripts administrativos do FOCUSK STUDIO. Nenhum deles cria contas por cadastro público nem exige segredos no repositório.

> **Nota:** `tsx` **não** está em `devDependencies` — o `npx tsx` baixa/executa a ferramenta sob demanda (recomendado: adicionar `tsx` como devDependency em futura manutenção; pendência menor).

---

## `promote-admin.ts`

Promove um usuário **existente** ao papel `admin` (tabela `profiles.role`).

### Uso

```powershell
# forma interativa (recomendada)
npx tsx scripts/promote-admin.ts

# informando o e-mail na chamada (a confirmação interativa continua obrigatória)
npx tsx scripts/promote-admin.ts --email=voce@seudominio.com
```

### Pré-requisitos

1. `.env` presente na raiz com `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (o script carrega o `.env` automaticamente; variáveis de processo têm prioridade).
2. O usuário **já cadastrado** no site (papel inicial `client`, criado pelo gatilho em `0002_rls.sql`).

### O que acontece

1. Valida e-mail e localiza o usuário no Supabase Auth (`service_role`).
2. Lê o papel atual em `profiles`.
3. Exibe resumo e pede **confirmação literal: digite `promover`** — qualquer outra resposta cancela sem alterar nada.
4. Atualiza **apenas** `profiles.role` → `admin`.
5. Grava registro em `audit_logs` (`promote_admin`).

### O que ele NUNCA faz

- **Não cria conta administradora por cadastro público** — o signup sempre nasce `client`; este script é o único caminho de promoção.
- Não cria, reenvia ou redefine senhas.
- Não grava chaves, senhas ou tokens em log.
- Não altera `auth.users` (somente `profiles`).

### Erros comuns

| Mensagem | Causa | Solução |
| --- | --- | --- |
| `Falta NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY` | `.env` ausente/incompleto | copiar `.env.example` → `.env` e preencher |
| `Nenhum usuário com e-mail ...` | usuário ainda não se cadastrou | cadastrar-se pelo site (nasce `client`) e rodar de novo |
| `Usuário existe mas não tem perfil em 'profiles'` | gatilho de perfil não aplicado | `npm run db:migrate` |
| `Falha ao listar usuários` | chave inválida/expirada | conferir `SUPABASE_SERVICE_ROLE_KEY` no Supabase Dashboard |
| `já é administradora` | operação desnecessária | nenhum |

### Pós-execução

- Login em `/admin` deve funcionar para o e-mail promovido.
- Considerar adicionar o e-mail em `ADMIN_EMAILS` no painel de variáveis do deploy (guia em `.env.example`).

## `backup.ps1`

Gera backup completo do banco (schema + dados) em formato comprimido e aplica retenção local.

### Uso

```powershell
# DATABASE_URL no ambiente ou no .env
$env:DATABASE_URL = "postgresql://postgres.SEUREF:SENHA@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"
./scripts/backup.ps1

# ou passando direto
./scripts/backup.ps1 -DatabaseUrl "postgresql://..." -KeepDays 30
```

### Pré-requisitos

1. `pg_dump` no PATH (`winget install PostgreSQL.PostgreSQL`).
2. `DATABASE_URL` (Supabase → Project Settings → Database → Connection string → URI, modo *Session pooler*).

### O que faz

- Gera `backups/focusk-AAAAMMDD-HHMMSS.dump` (formato custom, comprimido).
- Remove dumps com mais de `KeepDays` dias (padrão 30).
- Imprime o comando de restauração (`pg_restore`).

> `backups/` está no `.gitignore`: o dump contém dados de clientes e **nunca** deve ir para o Git.

### Restauração

```powershell
pg_restore --dbname "$DATABASE_URL" --no-owner --no-privileges "backups/focusk-AAAAMMDD-HHMMSS.dump"
```

Passo a passo completo: [`docs/recuperacao.md`](../docs/recuperacao.md).

## Novos scripts

Ao adicionar scripts em `scripts/`:

1. Cabeçalho de uso (o que faz, como rodar, o que **não** faz).
2. Execução via `npx tsx scripts/<nome>.ts` (ESM).
3. Confirmação interativa para qualquer operação destrutiva ou de privilégio.
4. Nenhum segredo embutido; credenciais só de `.env`/process.env.
5. Atualizar este README.

## `setup-local.ps1`

Script de setup inicial para Windows (PowerShell). Faz:

- Verifica Node.js
- `npm install`
- Copia `.env.example` → `.env` se não existir
- Exibe instruções para: salvar a logo, criar conta Supabase, aplicar migrations, promover conta admin e rodar `npm run dev`

### Uso

```powershell
.\scripts\setup-local.ps1
```
