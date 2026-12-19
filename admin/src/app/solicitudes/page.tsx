"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { IconPicker } from "@/components/CategoryIcon";
import {
  ActionButton,
  Empty,
  Modal,
  PageHeader,
  Spinner,
} from "@/components/ui";
import { categoryLabel, loadCategories } from "@/lib/catalog";
import { dateShort, one } from "@/lib/format";
import { dbError, supabase, WEB_URL } from "@/lib/supabase";
import type { Category, CategoryRequest } from "@/lib/types";

type Row = CategoryRequest & {
  pro:
    | { id: string; name: string; headline: string }
    | { id: string; name: string; headline: string }[]
    | null;
};

const STATUS_PILL: Record<CategoryRequest["status"], string> = {
  pendiente: "pill-warn",
  aprobada: "pill-ok",
  rechazada: "pill-bad",
};

/** «No encuentro mi profesión / especialidad»: el admin la agrega, la junta con una existente o la rechaza. */
export default function Requests() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [tab, setTab] = useState<"pendientes" | "resueltas">("pendientes");
  const [acting, setActing] = useState<{
    row: Row;
    mode: "aprobar" | "juntar" | "rechazar";
  } | null>(null);

  const load = useCallback(async () => {
    const [{ data }, list] = await Promise.all([
      supabase()
        .from("category_requests")
        .select("*, pro:pros(id, name, headline)")
        .order("created_at", { ascending: false })
        .limit(500),
      loadCategories(),
    ]);
    setRows((data ?? []) as Row[]);
    setCats(list);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  const pending = (rows ?? []).filter((r) => r.status === "pendiente");
  const list =
    tab === "pendientes"
      ? pending
      : (rows ?? []).filter((r) => r.status !== "pendiente");
  const what = (r: CategoryRequest) =>
    r.parent_id
      ? `Especialidad nueva en ${cats.find((c) => c.id === r.parent_id)?.name ?? "¿?"}`
      : "Profesión nueva";

  return (
    <>
      <PageHeader
        title="Solicitudes"
        subtitle="Profesiones y especialidades que los profesionales no encontraron. Al aprobar, se crea la categoría (o se usa la que elijas) y el profesional queda en ella con un aviso."
      />
      <div className="mb-4 flex gap-2">
        <button
          type="button"
          className={`chip text-xs ${tab === "pendientes" ? "chip-on" : ""}`}
          onClick={() => setTab("pendientes")}
        >
          Pendientes ({pending.length})
        </button>
        <button
          type="button"
          className={`chip text-xs ${tab === "resueltas" ? "chip-on" : ""}`}
          onClick={() => setTab("resueltas")}
        >
          Historial
        </button>
      </div>
      {!rows ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty
          title={
            tab === "pendientes"
              ? "No hay solicitudes pendientes"
              : "Todavía no hay solicitudes resueltas"
          }
        />
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Solicitud</th>
                <th>Profesional</th>
                <th>Fecha</th>
                <th>{tab === "pendientes" ? "" : "Resultado"}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const pro = one(r.pro);
                return (
                  <tr key={r.id}>
                    <td className="max-w-md">
                      <span className="block font-semibold">{r.name}</span>
                      <span className="block text-xs text-muted">
                        {what(r)}
                      </span>
                      {r.note && (
                        <span className="block text-xs">«{r.note}»</span>
                      )}
                    </td>
                    <td className="text-sm">
                      {pro ? (
                        <>
                          <Link
                            href={`/profesionales?id=${pro.id}`}
                            className="font-medium hover:text-brand"
                          >
                            {pro.name}
                          </Link>
                          {WEB_URL && (
                            <a
                              className="ml-1 inline-flex text-muted hover:text-brand"
                              href={`${WEB_URL}/p/${pro.id}`}
                              target="_blank"
                              rel="noreferrer"
                              aria-label="Perfil público"
                            >
                              <ExternalLink className="size-3.5" />
                            </a>
                          )}
                          {pro.headline && (
                            <span className="block text-xs text-muted">
                              {pro.headline}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted">Perfil borrado</span>
                      )}
                    </td>
                    <td className="text-xs whitespace-nowrap">
                      {dateShort(r.created_at)}
                    </td>
                    <td>
                      {r.status === "pendiente" ? (
                        <span className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() =>
                              setActing({ row: r, mode: "aprobar" })
                            }
                          >
                            Aprobar
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() =>
                              setActing({ row: r, mode: "juntar" })
                            }
                          >
                            Juntar con una existente
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() =>
                              setActing({ row: r, mode: "rechazar" })
                            }
                          >
                            Rechazar
                          </button>
                        </span>
                      ) : (
                        <span className="text-xs">
                          <span className={`pill ${STATUS_PILL[r.status]}`}>
                            {r.status === "aprobada" ? "Aprobada" : "Rechazada"}
                          </span>
                          {r.category_id && (
                            <span className="block text-muted">
                              → {categoryLabel(r.category_id, cats)}
                            </span>
                          )}
                          {r.admin_note && (
                            <span className="block text-muted">
                              {r.admin_note}
                            </span>
                          )}
                          {r.resolved_at && (
                            <span className="block text-muted">
                              {dateShort(r.resolved_at)}
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {acting && (
        <Resolve
          row={acting.row}
          mode={acting.mode}
          cats={cats}
          onClose={() => setActing(null)}
          onDone={async () => {
            setActing(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function Resolve({
  row,
  mode,
  cats,
  onClose,
  onDone,
}: {
  row: Row;
  mode: "aprobar" | "juntar" | "rechazar";
  cats: Category[];
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [name, setName] = useState(row.name);
  const [note, setNote] = useState("");
  const [icon, setIcon] = useState("star");
  // Mismo nivel que pide: profesión nueva → categorías principales; especialidad → subcategorías de esa categoría.
  const options = row.parent_id
    ? cats.filter((c) => c.parent_id === row.parent_id)
    : cats.filter((c) => !c.parent_id);
  const [target, setTarget] = useState("");
  const parentName = row.parent_id
    ? cats.find((c) => c.id === row.parent_id)?.name
    : null;

  const run = async () => {
    if (mode === "aprobar" && name.trim().length < 2)
      throw new Error("Escribe un nombre.");
    if (mode === "juntar" && !target)
      throw new Error("Elige con cuál juntarla.");
    const { error } = await supabase().rpc("resolve_category_request", {
      p_request: row.id,
      p_approve: mode !== "rechazar",
      p_category: mode === "juntar" ? target : null,
      p_name: mode === "aprobar" ? name.trim() : null,
      p_note: note.trim(),
      p_icon: mode === "aprobar" && !row.parent_id ? icon : "",
    });
    if (error) throw new Error(dbError(error));
    await onDone();
  };

  return (
    <Modal
      title={
        mode === "aprobar"
          ? "Aprobar solicitud"
          : mode === "juntar"
            ? "Juntar con una existente"
            : "Rechazar solicitud"
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-3 text-sm">
        <p>
          <strong>{row.name}</strong> ·{" "}
          <span className="text-muted">
            {parentName ? `especialidad de ${parentName}` : "profesión nueva"}
          </span>
          {row.note && <span className="block text-muted">«{row.note}»</span>}
        </p>
        {mode === "aprobar" && (
          <label className="label">
            Nombre{" "}
            {parentName
              ? `de la especialidad (dentro de ${parentName})`
              : "de la categoría nueva"}
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
            <span className="text-muted">
              Corrige la ortografía si hace falta.
            </span>
          </label>
        )}
        {mode === "aprobar" && !parentName && (
          <div className="label">
            Ícono de la categoría
            <IconPicker value={icon} onChange={setIcon} />
            <span className="text-muted">Queda antes de «Otros servicios»; el orden se cambia en Categorías.</span>
          </div>
        )}
        {mode === "juntar" && (
          <label className="label">
            {parentName ? `Especialidad de ${parentName}` : "Categoría"}
            <select
              className="input"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="">— Elige —</option>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.active ? "" : " (inactiva)"}
                </option>
              ))}
            </select>
            {options.length === 0 && (
              <span className="text-muted">
                No hay opciones de ese nivel; mejor apruébala como nueva.
              </span>
            )}
          </label>
        )}
        <label className="label">
          Nota para el profesional (opcional)
          <input
            className="input"
            value={note}
            maxLength={300}
            placeholder={
              mode === "rechazar"
                ? "Ya existe como «Penal», elígela en tus categorías."
                : ""
            }
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <ActionButton
          className={`btn ${mode === "rechazar" ? "btn-danger" : "btn-primary"}`}
          onAction={run}
        >
          {mode === "aprobar"
            ? "Crear y asignar"
            : mode === "juntar"
              ? "Asignar esa"
              : "Rechazar"}
        </ActionButton>
      </div>
    </Modal>
  );
}
