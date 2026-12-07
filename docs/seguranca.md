# Segurança

Guia prático do que já está protegido, o que depende de você e como agir em caso
de incidente. Estado verificado em **07/12/2026**, com o site em produção.

> **Regra de ouro:** o maior risco de um site como este não é "alguém invadir o
> código" — é **credencial vazada** (senha fraca, chave secreta exposta, 2FA
> desligado). O código já foi escrito para não confiar no navegador.

---

## 1. Estado atual (verificado)

| Proteção | Estado | Onde |
| --- | --- | --- |
| RLS ativo em todas as tabelas | ✅ | Supabase (`0001`–`0008`) |
| Cliente só vê os próprios dados | ✅ | policies + `current_client_id()` |
| Papel admin lido do banco (`profiles.role`) | ✅ | `src/lib/auth.ts` |
| Admin nunca nasce de cadastro público | ✅ | login sem signup; promoção manual |
| `service_role`/secret key só no servidor | ✅ | nunca importada em Client Component |
| Chave pública no navegador | ✅ | apenas `sb_publishable_...` (verificado no bundle) |
| Download por URL assinada (5 min) | ✅ | `/api/client/files/[id]/download` |
| Upload de qualquer tipo, direto ao Storage (URL assinada) | ✅ | `upload-url` + `complete`; bucket privado, download sempre como anexo |
| Galeria pública do portfólio separada | ✅ | bucket `portfolio` (público) + `project_images` (escrita só admin); arquivos de cliente continuam privados |
| Limite de corpo da Vercel (~4,5 MB) contornado | ✅ | bytes não passam pela função serverless |
| Rate limit nas rotas sensíveis | ✅ | `rateLimit()` (em memória) |
| Auditoria append-only | ✅ | `audit_logs` + painel `/admin/auditoria` |
| Guarda contra elevação de privilégio | ✅ | `guard_profile_changes()` (`0007`) |
| Pagamentos desligados | ✅ | `PAYMENTS_ENABLED=false` |
| Segredos fora do Git | ✅ | `.gitignore` bloqueia `.env*` |
| Sentry / alerta de erro | ⏳ pendente | falta `SENTRY_DSN` |
| 2FA nas contas (GitHub/Vercel/Supabase) | ⏳ **sua ação** | — |
| Senha do e-mail trocada (foi exposta no chat) | ⏳ **sua ação** | — |
| Backup automático | ⏳ rotina manual pronta | [`monitoramento-e-backup.md`](monitoramento-e-backup.md) |

---

## 2. Inventário de credenciais

| Credencial | Sensibilidade | Onde pode existir |
| --- | --- | --- |
| `sb_publishable_...` (chave pública) | Baixa (vai ao navegador por design) | bundle público, `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `sb_secret_...` / `service_role` | **Crítica** — ignora RLS | só `SUPABASE_SERVICE_ROLE_KEY` na Vercel (server) |
| Senha do banco (`DATABASE_URL`) | **Crítica** | só no seu gerenciador/terminal (nunca no repo) |
| `AI_API_KEY` | Média (custo) | Vercel (server) |
| Senhas de login do site | Alta | hash no Supabase Auth |
| Tokens da Vercel/Supabase/GitHub | **Crítica** | gerenciador de senhas + 2FA |

**Nunca**: colar chave secreta em chat, print, vídeo, issue ou commit.
**Sempre**: colar direto no painel do provedor (Vercel → Environment Variables).

---

## 3. Ações imediatas (faça hoje)

1. **Trocar a senha** que foi compartilhada em conversa (`kednafernandes7@gmail.com`):
   Gmail → Segurança → alterar senha. Se usou a mesma em outros lugares, troque lá também.
2. **Ativar 2FA** (autenticação em dois fatores):
   - GitHub → Settings → Password and authentication → Two-factor authentication
   - Vercel → Account Settings → Security → Two-Factor Authentication
   - Supabase → Account → Security → Multi-factor authentication
3. **Senha única por serviço** — use gerenciador (Bitwarden, 1Password, Proton Pass).
4. Confirmar que **ninguém mais** tem acesso aos projetos (Vercel → Settings → Members; Supabase → Organization → Members).

---

## 4. Rotação de chaves (se algo vazar)

### 4.1 Chave secreta do Supabase (nova API key)

1. Supabase → **Project Settings → API Keys**.
2. Em **Secret keys**, crie uma nova chave (`sb_secret_...`) ou **revogue** a comprometida.
3. Vercel → **Settings → Environment Variables** → atualize `SUPABASE_SERVICE_ROLE_KEY`.
4. **Redeploy** (Deployments → Redeploy) para o servidor passar a usar a nova chave.
5. Confira `GET /api/health` → `database: configured`.

> Revogar a antiga **não apaga dados**; apenas invalida a credencial.

### 4.2 Chave pública (publishable)

1. Supabase → API Keys → **Publishable key** → rotacione.
2. Atualize `NEXT_PUBLIC_SUPABASE_ANON_KEY` na Vercel e faça redeploy.
3. O site continua funcionando; visitantes não percebem.

### 4.3 Chaves legadas (anon / service_role JWT)

Se o projeto ainda usa o modelo antigo:

1. Supabase → API Keys → **Legacy API keys** → "Rotate" / gerar novas.
2. Atualize as duas variáveis na Vercel e faça redeploy.
3. **Atenção:** rotacionar o **JWT secret** (Settings → JWT) invalida **todas as sessões** — todos precisarão entrar de novo. Só faça se houver suspeita real.

### 4.4 Senha do banco (`DATABASE_URL`)

1. Supabase → Settings → Database → **Reset database password**.
2. Atualize onde a string estiver guardada (gerenciador, scripts locais).
3. O site em produção **não** usa essa senha (usa a API do Supabase) — não precisa redeploy.

---

## 5. Verificar o RLS (você mesmo, no SQL Editor)

### 5.1 Todas as tabelas com RLS ligado

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```

Esperado: **`rowsecurity = true`** em todas.

### 5.2 Políticas existentes

```sql
select tablename, policyname, roles, cmd
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
```

### 5.3 Teste real: anônimo não vê dados internos

```sql
begin;
set local role anon;
select count(*) as arquivos from public.files;      -- esperado: 0
select count(*) as perfis  from public.profiles;    -- esperado: 0
select count(*) as auditoria from public.audit_logs;-- esperado: 0
rollback;
```

> Se algum desses retornar linhas, **pare e me avise** — há policy faltando.

### 5.4 Quem é admin hoje

```sql
select email, role, is_active
from public.profiles
order by created_at desc;
```

---

## 6. Superfícies de ataque e mitigações

| Vetor | Mitigação no projeto |
| --- | --- |
| Força bruta no login | rate limit + política de senha do Supabase Auth |
| Ver dados de outro cliente | RLS por `client_id` + API revalida no banco |
| Baixar arquivo privado por URL | URL assinada de 5 min, emitida só após checar dono |
| Elevar-se a admin | papel só muda via `service_role`; trigger `profiles_guard` |
| Abuso do formulário de contato | 5 req/min por IP |
| Injeção em campos de texto | validação com Zod + queries parametrizadas |
| Webhook falso de pagamento | HMAC + idempotência (módulo desligado) |
| XSS | React escapa por padrão; sem `dangerouslySetInnerHTML` em conteúdo do usuário |
| Vazamento de segredo no Git | `.gitignore` + revisão de variáveis |

**Limitações honestas:**

- Rate limit é **em memória por instância** — em serverless não é distribuído.
  Protege abuso pontual, **não** é anti-DDoS.
- Sem WAF/CDN dedicado; a Vercel absorve tráfego normal, não um ataque massivo.
- Sem Sentry, erros só aparecem nos logs do painel da Vercel.

---

## 7. Auditoria

- Toda ação relevante grava em `audit_logs` (ator, ação, entidade, data) — never senhas/tokens.
- Painel: `/admin/auditoria`.
- Em incidente, **exporte a trilha antes de qualquer limpeza**:

```sql
select * from public.audit_logs order by created_at desc limit 500;
```

---

## 8. Resposta a incidentes (ordem)

1. **Conter** — revogar a credencial afetada / desativar a parte comprometida.
2. **Registrar** — data, sintoma, ação (log + `audit_logs`).
3. **Restaurar** — se dados foram perdidos/alterados, seguir [`recuperacao.md`](recuperacao.md).
4. **Validar** — `/api/health`, login admin/cliente, RLS (seção 5).
5. **Aprender** — causa raiz; corrigir rotina (backup, permissão, 2FA).

| Sintoma | Suspeita | Primeira ação |
| --- | --- | --- |
| `database: not_configured` | env apagada/errada | conferir Vercel → Environment Variables |
| Erro 500 em massa | migration/consulta | ver logs; restaurar dump anterior se preciso |
| Chave secreta exposta | print/chat/repo | rotacionar (seção 4.1) + auditar acessos |
| Login estranho | senha vazada | redefinir senha do usuário + encerrar sessões no Supabase Auth |
| Dados sumiram | exclusão/erro | restaurar backup mais recente |
| Cobrança inesperada | pagamento ligado por engano | garantir `PAYMENTS_ENABLED=false` e revisar webhook |

---

## 9. LGPD e dados de clientes

- Colete o mínimo: nome, e-mail e arquivos do projeto.
- Não use dados de cliente para marketing sem consentimento.
- Pedido de exclusão: apagar arquivos do Storage, registros em `files`/`approvals` e, se aplicável, a conta em `auth.users` (a exclusão em cascata remove o perfil).
- Backups contêm dados pessoais: guarde com acesso restrito e defina retenção (sugestão: 30 dias).
- Política publicada no site: `/privacidade`.

---

## 10. Checklist

- [ ] Senha exposta no chat trocada
- [ ] 2FA no GitHub
- [ ] 2FA na Vercel
- [ ] 2FA no Supabase
- [ ] Revisão de membros/acessos nos três serviços
- [ ] `GET /api/health` conferido (`database: configured`)
- [ ] RLS verificado (seção 5)
- [ ] Backup manual executado (ver [`monitoramento-e-backup.md`](monitoramento-e-backup.md))
- [ ] Restauração testada em banco descartável
- [ ] Rotina de backup agendada (lembrete semanal)
- [ ] Sentry configurado (opcional)
- [ ] Monitor de uptime externo (opcional)
