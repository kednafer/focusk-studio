export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-bone">
      <div className="flex flex-col items-center gap-4">
        <span
          aria-hidden="true"
          className="h-10 w-10 animate-spin rounded-full border-2 border-graphite/15 border-t-orange"
        />
        <p className="label-mono text-graphite-500">Carregando</p>
        <span className="sr-only" role="status">
          Carregando conteúdo
        </span>
      </div>
    </div>
  );
}
