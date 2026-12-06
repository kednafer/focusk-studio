# Deploy

Como publicar o FOCUSK STUDIO em produção. **Estado: aguardando aprovação** — nenhuma conta de hospedagem ou domínio foi criada (nenhum domínio será registrado sem aprovação explícita).

---

## 1. Opções de hospedagem (comparação — 05/12/2026, aprox.)

| Provedor | Custo estimado | Prós | Contras | Estado |
| --- | --- | --- | --- | --- |
| **Vercel** (candidato) | Hobby **US$ 0** (100 GB transferência, 1M invocações/mês) — mas **somente uso não comercial**; **Pro US$ 20/mês** | Nativa para Next.js, deploy automático do Git, SSL automático | ⚠️ site de estúdio com clientes é uso comercial → **Pro provavelmente obrigatório** (confirmar) | aguardando aprovação |
| **Render** | Free para web services (limitado; **hibernação** de instância ociosa — inadequado para produção); pagos **não verificados** | Free generoso para testes | Hibernação derruba site ocioso | alternativa |
| **Fly.io** | Free: **US$ 5/mês** de crédito (até 3 Machines, 1 usuário, cartão obrigatório) | Preço por segundo, flexível | Requer mais configuração | alternativa |
| **Railway** | **não verificado** | Simples | Sem confirmação de preço | alternativa |

**Recomendação:** Vercel (confirmar exigência do plano Pro) — o `next.config.ts` e a estrutura App Router já são compatíveis.

## 2. Passo a passo (Vercel como exemplo)

1. **Aprovação** da hospedagem e do orçamento.
2. Criar conta → conectar o repositório Git (o repositório deve ser **privado** — ver CI em `infraestrutura.md`, componente 12).
3. **Variáveis de produção** — digitar no painel, **nunca** commitar:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_SITE_URL=https://<dominio>`
   - `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM` (após componente 7)
   - `SENTRY_DSN` (após componente 9)
   - `PAYMENTS_*` — **manter `PAYMENTS_ENABLED=false`**
4. Build command padrão (`npm run build`), Node **20.9+**.
5. Deploy de preview → validar `GET /api/health` → deploy de produção.
6. **Gate de qualidade antes de cada push:** `npm run typecheck && npm run lint && npm run build`.

## 3. Domínio, DNS e SSL

- **Estado: aguardando aprovação — não registrar nada sem aprovação explícita.**
- Com aprovado: registrar `.com.br` (**R$ 40,00/ano** aprox., Registro.br) → no painel do provedor de deploy adicionar o domínio → apontar os registros DNS informados (tipicamente `A`/`CNAME` para a Vercel).
- **SSL:** emitido automaticamente pela Vercel/Render (Let's Encrypt) — **custo R$ 0**.
- `NEXT_PUBLIC_SITE_URL` precisa passar a ser a URL HTTPS definitiva (afeta links e redirecionamentos).

## 4. CI/CD sem segredos (GitHub Actions — pendente)

- Repositório **privado**; workflow mínimo de CI:
  ```yaml
  # .github/workflows/ci.yml (esboço — a ser criado)
  # executa em cada push/PR:
  #   npm ci → npm run typecheck → npm run lint → npm run build
  ```
- **Nenhum segredo no repositório.** Se um dia houver deploy automatizado, as chaves vão em *Settings → Secrets and Variables → Actions* do GitHub.
- Orçamento: GitHub Free inclui **US$ 12/mês** de compute para Actions em repositório privado (aprox.).
- **Deploy automático no início: não recomendado** — fazer deploys manuais via painel até o CI estar estável.

## 5. Separação dev / prod

| Aspecto | Local (dev) | Produção |
| --- | --- | --- |
| URL | `http://localhost:3000` | `https://<dominio>` |
| Supabase | projeto de desenvolvimento **ou** modo demonstração (conteúdo fictício) | projeto de produção |
| E-mail | `console` (envia 0 e-mails) | `resend`/`smtp` verificado |
| Pagamentos | `false` (sandbox futura) | **`false` até aprovação** |
| Logs | console | painel do provedor + Sentry |
| Dados | seed fictício (`0004_seed_demo.sql`) | dados reais — **nunca** seed de demonstração |

> O seed fictício **nunca** deve ser aplicado no banco de produção.

## 6. Pós-deploy — checklist

- [ ] `GET /api/health` retorna `status: ok` na URL de produção
- [ ] Portfólio público carrega (com banco ou com fallback fictício rotulado)
- [ ] Login/recuperação de senha funcionam (e-mail real)
- [ ] `/admin` nega acesso a usuário sem papel `admin` (403/redirect)
- [ ] `/cliente` nega acesso a usuário sem papel `client`
- [ ] `POST /api/contact` grava auditoria e responde coerentemente com o estado do e-mail
- [ ] Pagamentos: `checks.payments === "disabled"`
- [ ] Env vars de produção preenchidas **pelo painel** (nenhuma no Git)
- [ ] Backup agendado + **restauração testada** ([`recuperacao.md`](recuperacao.md))
