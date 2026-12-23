"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ActionButton, Avatar, Empty, Modal, PageHeader, Spinner } from "@/components/ui";
import { dateShort, dateTime, MODE_LABEL, one, STATUS_LABEL } from "@/lib/format";
import { must, supabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

type ProLink = { id: string; name: string; suspended: boolean };
type Row = Profile & { pros: ProLink | ProLink[] | null };
type Filter = "todos" | "profesionales" | "bloqueados" | "admins";

const FILTERS: [Filter, string][] = [
  ["todos", "Todos"],
  ["profesionales", "Con perfil profesional"],
  ["bloqueados", "Bloqueados"],
  ["admins", "Administradores"],
];

/** Todas las cuentas: buscar, ver, bloquear y hacer administrador. */
export default function Users() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("todos");
  const [me, setMe] = useState("");
  const [open, setOpen] = useState<Row | null>(null);

  const load = useCallback(async () => {
    let query = supabase().from("profiles").select("*, pros!pros_owner_id_fkey(id, name, suspended)").order("created_at", { ascending: false }).limit(300);
    const text = q.trim().replace(/[,()%]/g, "");
    if (text) query = query.or(`full_name.ilike.%${text}%,email.ilike.%${text}%,phone.ilike.%${text}%`);
    if (filter === "bloqueados") query = query.eq("blocked", true);
    if (filter === "admins") query = query.eq("is_admin", true);
    const { data } = await query;
    let list = (data ?? []) as Row[];
    if (filter === "profesionales") list = list.filter((u) => one(u.pros));
    setRows(list);
  }, [q, filter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  useEffect(() => {
    supabase()
      .auth.getUser()
      .then(({ data }) => setMe(data.user?.id ?? ""));
  }, []);

  const update = async (id: string, values: Partial<Profile>) => {
    await must(supabase().from("profiles").update(values).eq("id", id));
    await load();
  };

  return (
    <>
      <PageHeader title="Usuarios" subtitle="Toda cuenta es usuario; además puede tener un perfil profesional." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-xs" placeholder="Nombre, correo o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
        {FILTERS.map(([key, label]) => (
          <button key={key} type="button" className={`chip text-xs ${filter === key ? "chip-on" : ""}`} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>
      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty title="Sin resultados" />
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Alta</th>
                <th>Perfil profesional</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => {
                const pro = one(u.pros);
                return (
                  <tr key={u.id} className={u.blocked ? "opacity-60" : ""}>
                    <td>
                      <button type="button" className="flex cursor-pointer items-center gap-2 text-left" onClick={() => setOpen(u)}>
                        <Avatar path={u.avatar_path} name={u.full_name || u.email} size={32} />
                        <span>
                          <span className="font-medium">
                            {u.full_name || "Sin nombre"} {u.is_admin && <span className="pill pill-dark">Admin</span>}{" "}
                            {u.blocked && <span className="pill pill-bad">Bloqueado</span>}
                          </span>
                          <span className="block text-xs text-muted">
                            {u.email} {u.phone && `· ${u.phone}`}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="text-xs whitespace-nowrap">{dateShort(u.created_at)}</td>
                    <td className="text-xs">
                      {pro ? (
                        <Link href={`/profesionales?id=${pro.id}`} className="font-medium hover:text-brand">
                          {pro.name} {pro.suspended && <span className="pill pill-bad">Suspendido</span>}
                        </Link>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      <div className="flex flex-wrap justify-end gap-1">
                        {u.id !== me && (
                          <>
                            <ActionButton
                              className={`btn btn-sm ${u.blocked ? "" : "btn-danger"}`}
                              confirm={u.blocked ? undefined : "¿Bloquear? No podrá agendar citas y su perfil profesional dejará de aparecer."}
                              onAction={() => update(u.id, { blocked: !u.blocked })}
                            >
                              {u.blocked ? "Desbloquear" : "Bloquear"}
                            </ActionButton>
                            <ActionButton
                              className="btn btn-sm"
                              confirm={u.is_admin ? "¿Quitar permisos de administrador?" : "¿Hacer administrador? Podrá ver y cambiar todo."}
                              onAction={() => update(u.id, { is_admin: !u.is_admin })}
                            >
                              {u.is_admin ? "Quitar admin" : "Hacer admin"}
                            </ActionButton>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {open && <UserDetail user={open} onClose={() => setOpen(null)} />}
    </>
  );
}

type Appt = {
  id: string;
  starts_at: string;
  status: string;
  mode: string;
  service_name: string;
  pro: { name: string; timezone: string } | { name: string; timezone: string }[] | null;
};

function UserDetail({ user, onClose }: { user: Row; onClose: () => void }) {
  const [appts, setAppts] = useState<Appt[] | null>(null);
  const [counts, setCounts] = useState({ reviews: 0, reports: 0 });

  useEffect(() => {
    const db = supabase();
    Promise.all([
      db
        .from("appointments")
        .select("id, starts_at, status, mode, service_name, pro:pros(name, timezone)")
        .eq("client_id", user.id)
        .order("starts_at", { ascending: false })
        .limit(20),
      db.from("reviews").select("id", { count: "exact", head: true }).eq("client_id", user.id),
      db.from("reports").select("id", { count: "exact", head: true }).eq("reporter_id", user.id),
    ]).then(([a, r, rp]) => {
      setAppts((a.data ?? []) as Appt[]);
      setCounts({ reviews: r.count ?? 0, reports: rp.count ?? 0 });
    });
  }, [user.id]);

  const pro = one(user.pros);
  return (
    <Modal title={user.full_name || user.email} onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        <p className="text-muted">
          {user.email} {user.phone && `· ${user.phone}`} · alta {dateShort(user.created_at)}
          {user.terms_accepted_at && ` · aceptó términos ${dateShort(user.terms_accepted_at)}`}
        </p>
        {pro && (
          <p>
            Perfil profesional:{" "}
            <Link href={`/profesionales?id=${pro.id}`} className="font-semibold text-brand">
              {pro.name}
            </Link>
          </p>
        )}
        <p className="text-muted">
          {counts.reviews} reseñas escritas · {counts.reports} reportes enviados
        </p>
        <div>
          <p className="mb-1 text-xs font-semibold text-muted uppercase">Últimas citas como usuario</p>
          {!appts ? (
            <Spinner />
          ) : appts.length === 0 ? (
            <p className="text-muted">Ninguna.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {appts.map((a) => {
                const p = one(a.pro);
                return (
                  <li key={a.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                    <span className="capitalize">{dateTime(a.starts_at, p?.timezone)}</span>
                    <span className="text-muted">
                      {p?.name} · {a.service_name} · {MODE_LABEL[a.mode]} · {STATUS_LABEL[a.status]}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
