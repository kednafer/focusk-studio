# Pagamentos

> **ESTADO ATUAL: MÓDULO DESATIVADO.** `PAYMENTS_ENABLED=false` é o valor padrão em `.env.example`. Enquanto for `false`, **nenhum checkout é criado** e nenhum valor é cobrado. Ativar exige aprovação comercial explícita e o roteiro completo deste documento.

O código do módulo está integrado (tipos `orders`/`subscriptions`, tabela `webhook_events`, leitura de `PAYMENTS_*` em `src/lib/env.ts`), mas **não foi habilitado nem testado em sandbox**.

---

## 1. Regras inegociáveis (valem mesmo após ativação)

1. **A área do cliente nunca é bloqueada nem apagada por falha de pagamento.** A migration `0001_init.sql` define `subscriptions.access_on_past_due BOOLEAN NOT NULL DEFAULT true`. O atraso pode gerar cobrança/nova tentativa — **nunca** revogar acesso nem apagar arquivos por isso.
2. **Webhook idempotente:** antes de processar qualquer evento, gravar em `webhook_events` com **UNIQUE `(provider, event_id)`**. Evento repetido → retorna sucesso sem reprocessar (evita cobrança duplicada).
3. **Assinatura do webhook obrigatória** (`PAYMENTS_WEBHOOK_SECRET`) antes de aceitar eventos em produção.
4. **Começar em sandbox** (`PAYMENTS_MODE=sandbox`) e só migrar para `production` após teste ponta-a-ponta.
5. **Nenhum dado de cartão** passa pelo nosso servidor — pagamento acontece na página do gateway.

---

## 2. Comparação de provedores (Brasil)

**Consulta: 05/12/2026 — valores aproximados, sujeitos a alteração; confirmar no site oficial antes de contratar.**

| Provedor | Pix | Cartão de crédito | Boleto | Mensalidade | Observações |
| --- | --- | --- | --- | --- | --- |
| **Mercado Pago** | 0,99% | 4,98% à vista / 2,95% em 30 dias | ~R$ 3,99 | R$ 0 | Checkout amplamente usado no Brasil; assinaturas suportadas |
| **Stripe (Brasil)** | 1,19% | 3,99% + R$ 0,39 | R$ 3,45 | R$ 0 | Ótima API/SDK; +2% para cartões internacionais |
| **Pagar.me (Stone Essencial)** | 0,99% | 4,19% à vista (6x 13,63%, 12x 20,95%) | R$ 1,99 | R$ 0 | Plano sem mensalidade; taxas de parcelamento altas |
| **Asaas** | R$ 2,15 fixo | R$ 0,49 + 2,99% | R$ 2,15 fixo | R$ 0 | Cobrança recorrente forte; recebimento D+32 no cartão; promoção de 3 meses mencionada na fonte |
| **InfinitePay (Link de Pagamento)** | não incluso no link | 1,37% débito / 3,15% crédito até R$ 20 mil/mês | não incluso no link | R$ 0 | Link aceita **somente cartão**; tabela varia por plano de recebimento |

**Como escolher (decisão da administradora — aguardando aprovação):**
- Quer Pix + boleto + cartão com API simples → **Mercado Pago** ou **Asaas**.
- Quer melhor API/documentação e produto internacional → **Stripe**.
- Quer taxa fixa baixa em Pix/boleto e já opera com Stone → **Asaas** ou **Pagar.me**.
- Cobrança **recorrente (assinatura)** é fator decisivo: validar suporte a "subscriptions" no provedor escolhido antes de fechar (**suporte específico a assinaturas: não verificado para todos**).

---

## 3. Fluxo previsto (quando — e somente quando — aprovado)

1. **Conta no gateway** → chaves de teste (sandbox).
2. **Env vars:** `PAYMENTS_PROVIDER`, `PAYMENTS_PUBLIC_KEY`, `PAYMENTS_SECRET_KEY`, `PAYMENTS_WEBHOOK_SECRET`, `PAYMENTS_MODE=sandbox`. Manter `PAYMENTS_ENABLED=false` durante os testes.
3. **Webhook:** registrar URL `https://<dominio>/api/webhooks/<provider>` com assinatura; confirmar que eventos repetidos são absorvidos pela UNIQUE `(provider, event_id)` em `webhook_events`.
4. **Teste ponta-a-ponta:** pedido de teste → pagamento em sandbox → evento recebido → `orders`/`subscriptions` atualizados → **idempotência confirmada** (reenviar o mesmo evento e observar ausência de duplicação).
5. **Regra de acesso:** verificar que falha de pagamento **não** altera `access_on_past_due` para `false` e não remove arquivos do cliente.
6. **Aprovação final** da administradora → `PAYMENTS_ENABLED=true` → `PAYMENTS_MODE=production` → primeiro cobrimento real monitorado.

## 4. Custos de transação — exemplo ilustrativo

Para uma venda de **R$ 1.000 no Pix** (aprox., 05/12/2026):

| Provedor | Taxa Pix | Líquido aproximado |
| --- | --- | --- |
| Mercado Pago / Pagar.me / Stripe | 0,99% – 1,19% | ~R$ 988 – R$ 990 |
| Asaas | R$ 2,15 fixo | ~R$ 997,85 |

Para **R$ 1.000 no cartão à vista**: Mercado Pago ~R$ 950 (4,98%), Stripe ~R$ 960 (3,99% + R$ 0,39), Pagar.me ~R$ 958 (4,19%), Asaas ~R$ 970 (2,99% + R$ 0,49).
*Valores aritméticos sobre taxas aproximadas — use apenas para comparação relativa.*

## 5. Checklist de ativação (todos marcados = só então ativar)

- [ ] Escolha comercial do gateway aprovada
- [ ] Conta verificada (KYC) e chaves de produção obtidas
- [ ] `PAYMENTS_WEBHOOK_SECRET` configurado e webhook respondendo
- [ ] Sandbox testado ponta-a-ponta, incluindo **reenvio idempotente** do evento
- [ ] Confirmado que atraso de pagamento **não** bloqueia a área do cliente
- [ ] Termos, reembolso e recibo documentados
- [ ] `PAYMENTS_MODE=production`
- [ ] `PAYMENTS_ENABLED=true` (aprovação final registrada)
