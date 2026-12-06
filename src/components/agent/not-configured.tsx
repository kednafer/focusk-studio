/**
 * Estado literal de "Agente de IA não configurado".
 *
 * Exibe as variáveis necessárias e como configurar. NUNCA simula respostas
 * nem sugere que a integração está ativa.
 */

type Props = {
  missing: string[];
  fallback: string;
};

const REQUIRED_VARS: Array<{ name: string; hint: string }> = [
  {
    name: "AI_PROVIDER",
    hint: "provedor: openai, anthropic ou google",
  },
  {
    name: "AI_API_KEY",
    hint: "chave da API do provedor (somente servidor)",
  },
  {
    name: "AI_MODEL",
    hint: "nome do modelo, ex.: gpt-4o-mini",
  },
];

const OPTIONAL_VARS: Array<{ name: string; hint: string }> = [
  { name: "AI_BASE_URL", hint: "endpoint alternativo (opcional)" },
  { name: "AI_MAX_TOOL_CALLS_PER_RUN", hint: "limite de ferramentas por execução (opcional)" },
];

export function NotConfigured({ missing, fallback }: Props) {
  return (
    <section
      className="rounded-[1.25rem] border border-orange/40 bg-orange-50 p-5 sm:p-6"
      role="status"
      aria-live="polite"
    >
      <p className="label-mono text-orange">Integração de IA</p>

      <h2 className="mt-2 font-display text-xl font-extrabold tracking-tight text-graphite">
        Agente de IA não configurado
      </h2>

      <p className="mt-2 text-sm leading-relaxed text-graphite-600">
        Este chat não funciona porque nenhuma chave de IA está configurada no
        servidor. Nenhuma resposta é simulada aqui — nada é enviado, criado ou
        excluído enquanto a integração estiver ausente.
      </p>

      {missing.length > 0 ? (
        <div className="mt-4">
          <p className="text-sm font-semibold text-graphite">
            Faltando agora:
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {missing.map((name) => (
              <li
                key={name}
                className="chip border-orange/50 bg-white text-orange"
              >
                {name}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-4 text-sm text-graphite-600">
          A integração segue desativada. Nenhuma variável específica foi
          sinalizada como ausente — confira
          <code className="mx-1 font-mono text-xs">.env.local</code>
          e os logs do servidor.
        </p>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="label-mono text-graphite-500">Variáveis necessárias</p>
          <ul className="mt-2 space-y-2 text-sm text-graphite-700">
            {REQUIRED_VARS.map((variable) => (
              <li key={variable.name}>
                <code className="font-mono text-[0.78rem] font-semibold text-graphite">
                  {variable.name}
                </code>
                <span className="block text-xs text-graphite-500">
                  {variable.hint}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="label-mono text-graphite-500">Opcionais</p>
          <ul className="mt-2 space-y-2 text-sm text-graphite-700">
            {OPTIONAL_VARS.map((variable) => (
              <li key={variable.name}>
                <code className="font-mono text-[0.78rem] font-semibold text-graphite">
                  {variable.name}
                </code>
                <span className="block text-xs text-graphite-500">
                  {variable.hint}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-graphite/10 bg-white p-4">
        <p className="label-mono text-graphite-500">Como configurar</p>
        <ol className="mt-2 space-y-1.5 text-sm leading-relaxed text-graphite-700">
          <li>
            1. Abra o arquivo{" "}
            <code className="font-mono text-xs">.env.local</code> na raiz do
            projeto (use <code className="font-mono text-xs">.env.example</code>{" "}
            como referência).
          </li>
          <li>
            2. Preencha{" "}
            <code className="font-mono text-xs">AI_PROVIDER</code>,{" "}
            <code className="font-mono text-xs">AI_API_KEY</code> e{" "}
            <code className="font-mono text-xs">AI_MODEL</code>.
          </li>
          <li>
            3. Reinicie o servidor (<code className="font-mono text-xs">npm run dev</code>)
            e recarregue esta página.
          </li>
        </ol>
        <p className="mt-3 text-xs text-graphite-500">
          A chave fica só no servidor (nunca no navegador) e nunca aparece em
          respostas desta API.
        </p>
      </div>

      {fallback ? (
        <p className="mt-4 text-xs leading-relaxed text-graphite-500">
          {fallback}
        </p>
      ) : null}
    </section>
  );
}
