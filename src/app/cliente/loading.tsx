export default function ClientLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Carregando conteúdo da área do cliente"
      className="space-y-6"
    >
      <span className="sr-only">Carregando…</span>
      <div className="h-4 w-40 animate-pulse rounded-full bg-graphite/10" />
      <div className="h-10 w-2/3 max-w-lg animate-pulse rounded-2xl bg-graphite/10" />
      <div className="h-4 w-full max-w-2xl animate-pulse rounded-full bg-graphite/10" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-32 animate-pulse rounded-[var(--radius-card)] bg-graphite/10"
          />
        ))}
      </div>
      <div className="h-48 animate-pulse rounded-[var(--radius-card)] bg-graphite/10" />
    </div>
  );
}
