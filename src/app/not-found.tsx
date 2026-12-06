import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[calc(100dvh-var(--header-h))] items-center bg-pink">
      <div className="container-page py-20">
        <p className="label-mono mb-6 flex items-center gap-3 text-graphite-500">
          <span className="h-px w-8 bg-orange" />
          Erro 404
        </p>

        <h1 className="text-display max-w-4xl">
          Fora de
          <br />
          <span className="text-orange">foco</span>.
        </h1>

        <p className="mt-8 max-w-md text-lede text-graphite-700">
          Esta página não existe — ou saiu do ar. Volte ao início e siga por aqui.
        </p>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/" className="btn btn-primary">
            Página inicial
            <span aria-hidden="true">→</span>
          </Link>
          <Link href="/portfolio" className="btn btn-ghost">
            Ver projetos
          </Link>
        </div>
      </div>
    </div>
  );
}
