"use client";

import { useCallback, useEffect, useState } from "react";
import { ActionButton } from "@/components/ui";
import { TRIAL_LABEL, TRIAL_PILL, trialDaysLeft, trialState } from "@/lib/catalog";
import { dateShort, ymd } from "@/lib/format";
import { must, supabase } from "@/lib/supabase";
import type { Pro } from "@/lib/types";

type Move = { id: string; amount: number; reason: string; note: string; created_at: string };

const REASON: Record<string, string> = { referido: "Cuenta invitada", canje: "Canje", admin: "Ajuste del admin" };

/** Prueba gratis (fecha, sin vencimiento, +días) y créditos (saldo, movimientos, ajuste) de un profesional. */
export function TrialCredits({ pro, onChanged }: { pro: Pro; onChanged: () => Promise<void> }) {
  const [date, setDate] = useState(pro.trial_until ? ymd(new Date(pro.trial_until), pro.timezone) : "");
  const [days, setDays] = useState(15);
  const [amount, setAmount] = useState(10);
  const [note, setNote] = useState("");
  const [moves, setMoves] = useState<Move[]>([]);
  const state = trialState(pro);

  const loadMoves = useCallback(async () => {
    const { data } = await supabase().from("credit_ledger").select("id, amount, reason, note, created_at").eq("pro_id", pro.id).order("created_at", { ascending: false }).limit(20);
    setMoves((data ?? []) as Move[]);
  }, [pro.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void loadMoves();
  }, [loadMoves]);

  const setTrial = async (until: string | null) => {
    await must(supabase().from("pros").update({ trial_until: until }).eq("id", pro.id));
    await onChanged();
  };

  return (
    <section className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl bg-paper p-4">
        <p className="mb-2 flex flex-wrap items-center gap-2 font-semibold">
          Prueba gratis <span className={`pill ${TRIAL_PILL[state]}`}>{TRIAL_LABEL[state]}</span>
        </p>
        <p className="mb-3 text-muted">
          {pro.trial_until
            ? `${new Date(pro.trial_until) > new Date() ? "Termina" : "Terminó"} el ${dateShort(pro.trial_until, pro.timezone)} (${
                trialDaysLeft(pro.trial_until) >= 0 ? `quedan ${trialDaysLeft(pro.trial_until)} días` : `hace ${-trialDaysLeft(pro.trial_until)} días`
              })`
            : "No vence."}
          {state === "pago" && " Mientras pague su plan aparece en el mapa aunque la prueba venza."}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="label">
            Termina el
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <ActionButton
            className="btn btn-sm btn-dark"
            onAction={async () => {
              if (!date) throw new Error("Elige una fecha.");
              await setTrial(new Date(`${date}T23:59:59-06:00`).toISOString());
            }}
          >
            Guardar fecha
          </ActionButton>
        </div>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="label">
            Días
            <input className="input w-20" type="number" min={1} max={365} value={days} onChange={(e) => setDays(Math.min(365, Math.max(1, Number(e.target.value) || 1)))} />
          </label>
          <ActionButton
            className="btn btn-sm"
            onAction={async () => {
              // Desde hoy si ya venció; desde su fin si sigue vigente (como en la base).
              const base = pro.trial_until && new Date(pro.trial_until) > new Date() ? new Date(pro.trial_until) : new Date();
              const until = new Date(base.getTime() + days * 86400000);
              setDate(ymd(until, pro.timezone));
              await setTrial(until.toISOString());
            }}
          >
            + {days} días
          </ActionButton>
          {pro.trial_until && (
            <ActionButton className="btn btn-sm" confirm="¿Quitar el vencimiento? Aparecerá en el mapa con el plan gratis para siempre." onAction={() => setTrial(null)}>
              Sin vencimiento
            </ActionButton>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-paper p-4">
        <p className="mb-1 font-semibold">
          Créditos: {pro.credits} {pro.ref_code && <span className="ml-1 text-xs font-normal text-muted">código de invitación {pro.ref_code}</span>}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="label">
            Cantidad (− para quitar)
            <input className="input w-24" type="number" value={amount} onChange={(e) => setAmount(Math.trunc(Number(e.target.value) || 0))} />
          </label>
          <label className="label min-w-40 flex-1">
            Nota
            <input className="input" maxLength={200} value={note} placeholder="Regalo por…" onChange={(e) => setNote(e.target.value)} />
          </label>
          <ActionButton
            className="btn btn-sm btn-dark"
            onAction={async () => {
              if (!amount) throw new Error("Escribe una cantidad.");
              if (pro.credits + amount < 0) throw new Error(`Solo tiene ${pro.credits} créditos.`);
              await must(supabase().from("credit_ledger").insert({ pro_id: pro.id, amount, reason: "admin", note: note.trim() }));
              setNote("");
              await Promise.all([loadMoves(), onChanged()]);
            }}
          >
            {amount < 0 ? "Quitar" : "Dar"} créditos
          </ActionButton>
        </div>
        {moves.length > 0 && (
          <ul className="mt-3 divide-y divide-line text-xs">
            {moves.map((m) => (
              <li key={m.id} className="flex justify-between gap-2 py-1">
                <span>
                  {REASON[m.reason] ?? m.reason}
                  {m.note && <span className="text-muted"> · {m.note}</span>}
                </span>
                <span className="whitespace-nowrap">
                  <strong className={m.amount > 0 ? "text-money" : "text-bad"}>{m.amount > 0 ? `+${m.amount}` : m.amount}</strong>{" "}
                  <span className="text-muted">{dateShort(m.created_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
