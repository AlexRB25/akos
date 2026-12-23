"use client";

import { BadgeCheck, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ProDocuments } from "@/components/Documents";
import {
  ActionButton,
  Avatar,
  Empty,
  PageHeader,
  Spinner,
} from "@/components/ui";
import { categoryLabel, loadCategories } from "@/lib/catalog";
import { dateShort, one } from "@/lib/format";
import { must, supabase, WEB_URL } from "@/lib/supabase";
import type { Category, Pro } from "@/lib/types";

type Owner = { full_name: string; email: string };
type Row = Pick<
  Pro,
  | "id"
  | "name"
  | "headline"
  | "kind"
  | "avatar_path"
  | "verified"
  | "no_specialty"
  | "license"
  | "city"
  | "created_at"
> & {
  owner: Owner | Owner[] | null;
  pro_categories: { category_id: string }[];
  pro_documents: { status: string }[];
};
type Filter = "pendientes" | "sin_verificar" | "todos";

/** Revisión de documentos (foto del titular, identificación, cédula, certificados) y verificación de perfiles. */
export default function Verification() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [filter, setFilter] = useState<Filter>("pendientes");
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase()
      .from("pros")
      .select(
        "id, name, headline, kind, avatar_path, verified, no_specialty, license, city, created_at, owner:profiles!pros_owner_id_fkey(full_name, email), pro_categories(category_id), pro_documents!inner(status)",
      )
      .order("created_at", { ascending: true })
      .limit(500);
    setLoadError(error ? error.message : "");
    setRows((data ?? []) as Row[]);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
    loadCategories().then(setCats);
  }, [load]);

  const pending = (r: Row) =>
    r.pro_documents.filter((d) => d.status === "pendiente").length;
  const list = (rows ?? []).filter((r) =>
    filter === "pendientes"
      ? pending(r) > 0
      : filter === "sin_verificar"
        ? !r.verified
        : true,
  );
  const total = (rows ?? []).filter((r) => pending(r) > 0).length;

  return (
    <>
      <PageHeader
        title="Verificación"
        subtitle="Documentos que suben los profesionales. Solo tú y el profesional los ven. Al rechazar uno, el perfil deja de estar verificado y se le avisa."
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            ["pendientes", `Con documentos por revisar (${total})`],
            ["sin_verificar", "Sin verificar"],
            ["todos", "Todos con documentos"],
          ] as [Filter, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`chip text-xs ${filter === key ? "chip-on" : ""}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {!rows ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty
          title={
            loadError
              ? `No se pudo cargar: ${loadError}`
              : filter === "pendientes"
              ? "No hay documentos por revisar"
              : "Sin resultados"
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {list.map((r) => {
            const owner = one(r.owner);
            const needsLicense = r.pro_categories.some((pc) => {
              const c = cats.find((x) => x.id === pc.category_id);
              const parent = c?.parent_id
                ? cats.find((x) => x.id === c.parent_id)
                : null;
              return Boolean(c?.requires_license || parent?.requires_license);
            });
            return (
              <section key={r.id} className="card flex flex-col gap-3 text-sm">
                <div className="flex flex-wrap items-start gap-3">
                  <Avatar path={r.avatar_path} name={r.name} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1 font-semibold">
                      {r.name}{" "}
                      {r.verified && (
                        <BadgeCheck
                          className="size-4 text-brand"
                          aria-label="Verificado"
                        />
                      )}
                      {pending(r) > 0 && (
                        <span className="pill pill-warn">
                          {pending(r)} por revisar
                        </span>
                      )}
                      {needsLicense && (
                        <span className="pill pill-brand">Pide cédula</span>
                      )}
                    </p>
                    <p className="text-muted">
                      {r.kind === "negocio" ? "Negocio" : "Persona"} ·{" "}
                      {r.headline || "Sin titular"} · {r.city || "Sin ciudad"} ·
                      alta {dateShort(r.created_at)}
                    </p>
                    <p className="text-muted">
                      {owner?.full_name} · {owner?.email}
                    </p>
                    <p>
                      Categorías:{" "}
                      {r.pro_categories
                        .map((c) => categoryLabel(c.category_id, cats))
                        .join(", ") || (
                        <span className="text-muted">ninguna</span>
                      )}
                      {r.no_specialty && (
                        <span className="pill ml-1">
                          Dice que su profesión no tiene especialidad
                        </span>
                      )}
                    </p>
                    {r.license && (
                      <p>
                        Cédula capturada: <strong>{r.license}</strong>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ActionButton
                      className={`btn btn-sm ${r.verified ? "" : "btn-primary"}`}
                      confirm={
                        r.verified
                          ? undefined
                          : pending(r) > 0
                            ? "Aún tiene documentos sin revisar. ¿Marcar verificado de todos modos?"
                            : undefined
                      }
                      onAction={async () => {
                        await must(
                          supabase()
                            .from("pros")
                            .update({ verified: !r.verified })
                            .eq("id", r.id),
                        );
                        await load();
                      }}
                    >
                      {r.verified ? "Quitar verificado" : "Marcar verificado"}
                    </ActionButton>
                    <Link
                      className="btn btn-sm"
                      href={`/profesionales?id=${r.id}`}
                    >
                      Ficha
                    </Link>
                    {WEB_URL && (
                      <a
                        className="btn btn-sm"
                        href={`${WEB_URL}/p/${r.id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Perfil público <ExternalLink className="size-3.5" />
                      </a>
                    )}
                  </div>
                </div>
                <ProDocuments proId={r.id} onChanged={load} />
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
