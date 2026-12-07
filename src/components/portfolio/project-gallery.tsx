"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

type GalleryImage = {
  url: string;
  alt: string;
};

/**
 * Galeria visual do case com visualização ampliada.
 *
 * As imagens vêm do bucket público `portfolio` e já chegam com URL pronta do
 * servidor. O lightbox fecha com Esc, setas navegam e o clique no fundo fecha.
 */
export function ProjectGallery({ images }: { images: GalleryImage[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  useEffect(() => {
    if (openIndex === null) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenIndex(null);
      if (event.key === "ArrowRight") {
        setOpenIndex((index) => (index === null ? index : (index + 1) % images.length));
      }
      if (event.key === "ArrowLeft") {
        setOpenIndex((index) =>
          index === null ? index : (index - 1 + images.length) % images.length,
        );
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openIndex, images.length]);

  if (images.length === 0) return null;

  const current = openIndex === null ? null : images[openIndex];

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((image, index) => (
          <button
            key={image.url}
            type="button"
            onClick={() => setOpenIndex(index)}
            aria-label={`Ampliar imagem: ${image.alt}`}
            className="group relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-card)] border border-graphite/10 bg-white"
          >
            <Image
              src={image.url}
              alt={image.alt}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-graphite/0 transition-colors duration-500 group-hover:bg-graphite/10"
            />
            <span className="absolute bottom-3 right-3 rounded-full bg-white/90 px-3 py-1.5 label-mono text-graphite opacity-0 backdrop-blur transition-opacity duration-300 group-hover:opacity-100">
              ampliar
            </span>
          </button>
        ))}
      </div>

      {current && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Imagem ampliada: ${current.alt}`}
          onClick={() => setOpenIndex(null)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-graphite/95 p-4 md:p-10"
        >
          <button
            type="button"
            onClick={() => setOpenIndex(null)}
            aria-label="Fechar imagem"
            className="absolute right-4 top-4 rounded-full border border-white/25 px-4 py-2 label-mono text-white transition-colors hover:border-orange hover:text-orange md:right-8 md:top-8"
          >
            fechar ×
          </button>

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setOpenIndex((index) =>
                index === null ? index : (index - 1 + images.length) % images.length,
              );
            }}
            aria-label="Imagem anterior"
            className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/25 bg-graphite/60 px-3 py-2 text-white transition-colors hover:border-orange hover:text-orange md:left-8"
          >
            ←
          </button>

          <div
            className="relative max-h-[85vh] w-full max-w-5xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[var(--radius-card)] bg-graphite">
              <Image
                src={current.url}
                alt={current.alt}
                fill
                sizes="(max-width: 1024px) 100vw, 80vw"
                className="object-contain"
              />
            </div>
            <p className="mt-3 text-center text-sm text-white/70">{current.alt}</p>
          </div>

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setOpenIndex((index) => (index === null ? index : (index + 1) % images.length));
            }}
            aria-label="Próxima imagem"
            className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/25 bg-graphite/60 px-3 py-2 text-white transition-colors hover:border-orange hover:text-orange md:right-8"
          >
            →
          </button>
        </div>
      )}
    </>
  );
}
