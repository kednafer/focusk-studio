"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent } from "react";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL } from "@/lib/upload-limits";
import { apiJson } from "./api-client";
import { uploadProjectImage, type ProjectImage } from "./project-image-upload";
import { FormMessage } from "./ui";

type Tone = "error" | "success";

/**
 * Gerencia a galeria visual de um projeto: envia imagens direto ao Storage,
 * define a capa e remove itens. As imagens viram o portfólio público.
 */
export function ProjectGalleryManager({
  projectId,
  projectName,
  images: initialImages,
  coverUrl: initialCover,
  ready,
}: {
  projectId: string;
  projectName: string;
  images: ProjectImage[];
  coverUrl: string | null;
  ready: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<ProjectImage[]>(initialImages);
  const [cover, setCover] = useState<string | null>(initialCover);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: Tone } | null>(null);

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0 || busy) return;

    setBusy(true);
    setMessage(null);
    let added = 0;

    for (let index = 0; index < files.length; index++) {
      const file = files[index];

      if (!file.type.startsWith("image/")) {
        setMessage({
          text: `“${file.name}” não é uma imagem. Envie JPG, PNG, WEBP, AVIF, GIF ou SVG.`,
          tone: "error",
        });
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setMessage({
          text: `“${file.name}” passa de ${MAX_UPLOAD_LABEL}.`,
          tone: "error",
        });
        continue;
      }

      setProgress(`Enviando ${index + 1} de ${files.length}…`);
      const result = await uploadProjectImage(projectId, file);

      if (!result.ok) {
        setMessage({ text: result.message, tone: "error" });
        break;
      }

      setImages((current) => [...current, result.image]);
      if (result.coverUrl) setCover(result.coverUrl);
      added += 1;
    }

    setProgress(null);
    setBusy(false);

    if (added > 0) {
      setMessage({
        text: added === 1 ? "Imagem adicionada à galeria." : `${added} imagens adicionadas à galeria.`,
        tone: "success",
      });
      router.refresh();
    }
  }

  async function setAsCover(image: ProjectImage) {
    if (busy) return;
    setBusy(true);
    setMessage(null);

    const result = await apiJson(
      `/api/admin/projects/${projectId}/images/${image.id}`,
      "PATCH",
      { cover: true },
    );

    setBusy(false);

    if (!result.ok) {
      setMessage({ text: result.message, tone: "error" });
      return;
    }

    const data = result.data as { cover_url?: string | null } | undefined;
    setCover(data?.cover_url ?? image.url);
    setMessage({ text: "Capa atualizada.", tone: "success" });
    router.refresh();
  }

  async function removeImage(image: ProjectImage) {
    if (busy) return;
    if (
      !window.confirm(
        "Remover esta imagem da galeria? O arquivo também será apagado do armazenamento.",
      )
    ) {
      return;
    }

    setBusy(true);
    setMessage(null);

    const result = await apiJson(
      `/api/admin/projects/${projectId}/images/${image.id}`,
      "DELETE",
    );

    setBusy(false);

    if (!result.ok) {
      setMessage({ text: result.message, tone: "error" });
      return;
    }

    const data = result.data as { cover_url?: string | null } | undefined;
    setImages((current) => current.filter((entry) => entry.id !== image.id));
    setCover(data?.cover_url ?? (cover === image.url ? null : cover));
    setMessage({ text: "Imagem removida.", tone: "success" });
    router.refresh();
  }

  if (!ready) {
    return (
      <div className="rounded-2xl border border-orange/40 bg-orange-50 p-4 text-sm text-graphite-700">
        <p className="font-semibold text-orange-600">Galeria ainda não ativada no banco</p>
        <p className="mt-1">
          Rode a migration <code className="font-mono">0009_project_gallery.sql</code> no SQL
          Editor do Supabase e recarregue esta página para enviar imagens.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-dashed border-graphite/25 bg-bone/60 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-semibold">Enviar imagens para a galeria</p>
            <p className="mt-1 text-xs text-graphite-500">
              JPG, PNG, WEBP, AVIF, GIF ou SVG · até {MAX_UPLOAD_LABEL} cada (o limite
              final é o do projeto Supabase — Free: 50 MB). A primeira imagem vira a capa
              automaticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="btn btn-orange px-5 py-3 disabled:opacity-60"
          >
            {busy ? "Enviando…" : "Escolher imagens"}
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFiles}
          className="sr-only"
        />

        {progress && <p className="mt-3 label-mono text-orange">{progress}</p>}
        {message && (
          <div className="mt-3">
            <FormMessage message={message.text} tone={message.tone} />
          </div>
        )}
      </div>

      {images.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-graphite/25 p-8 text-center">
          <p className="font-semibold">Galeria vazia</p>
          <p className="mt-2 text-sm text-graphite-500">
            Envie mockups, aplicações e detalhes de “{projectName}”. Eles aparecem na
            página pública do projeto.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {images.map((image) => {
            const isCover = Boolean(cover && image.url === cover);
            return (
              <li
                key={image.id}
                className="overflow-hidden rounded-2xl border border-graphite/10 bg-white"
              >
                <div className="relative aspect-[4/3] bg-bone">
                  {image.url ? (
                    <Image
                      src={image.url}
                      alt={image.alt ?? `Imagem de ${projectName}`}
                      fill
                      sizes="(max-width: 640px) 100vw, 33vw"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-graphite-400">
                      imagem indisponível
                    </div>
                  )}
                  {isCover && (
                    <span className="absolute left-3 top-3 rounded-full bg-orange px-3 py-1 label-mono text-white">
                      capa
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 p-3">
                  <button
                    type="button"
                    onClick={() => setAsCover(image)}
                    disabled={busy || isCover}
                    className="rounded-full border border-graphite/20 px-3 py-1.5 text-xs font-semibold transition-colors hover:border-orange hover:text-orange disabled:cursor-default disabled:border-graphite/10 disabled:text-graphite-400"
                  >
                    {isCover ? "Capa atual" : "Definir capa"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeImage(image)}
                    disabled={busy}
                    className="rounded-full border border-graphite/20 px-3 py-1.5 text-xs font-semibold transition-colors hover:border-orange hover:text-orange disabled:opacity-50"
                  >
                    Remover
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
