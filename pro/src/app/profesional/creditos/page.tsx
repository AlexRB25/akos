"use client";

import { Coins, Copy, MessageCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ActionButton, Empty, PageHeader, Spinner } from "@/components/ui";
import { dateShort } from "@/lib/format";
import { USUARIOS_URL } from "@/lib/links";
import { trialState, useAppSettings } from "@/lib/plan";
import { rpc } from "@/lib/pro";
import { useSession } from "@/lib/session";
import { api, supabase } from "@/lib/supabase";
import type { CreditEntry } from "@/lib/types";

const REASON: Record<CreditEntry["reason"], string> = { referido: "Invitaste a alguien", canje: "Canje", admin: "Ajuste de Akos" };

export default function Credits() {
  const { pro, reload } = useSession();
  const settings = useAppSettings();
  const [rows, setRows] = useState<CreditEntry[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("credit_ledger").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false }).limit(200);
    setRows((data ?? []) as CreditEntry[]);
  }, [pro]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  if (!pro || !settings || rows === null) return <Spinner />;
  const link = `${USUARIOS_URL}/?ref=${pro.ref_code}`;
  const cost = settings.credits_per_month;
  const credits = pro.credits ?? 0;
  const state = trialState(pro);
  const message = `Encuentra profesionales cerca de ti y agenda tu cita en Akos: ${link}`;

  async function redeem() {
    setDone("");
    if (state.kind === "paid") {
      const { amount } = await api<{ amount: number }>("/api/creditos/canjear", {});
      setDone(`Listo: Stripe te descontará $${amount.toLocaleString("es-MX")} de tu siguiente pago.`);
    } else {
      const until = await rpc<string>("redeem_credits", {});
      setDone(`Listo: apareces en el mapa hasta el ${dateShort(until)}.`);
    }
    await Promise.all([reload(), load()]);
  }

  return (
    <>
      <PageHeader title="Créditos" subtitle="Invita a otras personas a Akos y gana meses gratis." />

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card flex flex-col gap-3">
          <p className="text-sm font-bold text-muted uppercase">Tu saldo</p>
          <p className="flex items-center gap-2 text-4xl font-black">
            <Coins className="size-8 text-brand" /> {credits}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-paper">
            <div className="h-full bg-brand" style={{ width: `${Math.min(100, (credits / cost) * 100)}%` }} />
          </div>
          <p className="text-sm text-muted">
            {credits >= cost ? `Ya puedes canjear ${cost} créditos por un mes gratis.` : `Te faltan ${cost - credits} créditos para un mes gratis.`}
          </p>
          {state.kind === "forever" ? (
            <p className="text-xs text-muted">Tu plan Gratis no vence; guarda tus créditos para cuando los necesites.</p>
          ) : (
            <ActionButton className="btn btn-primary self-start" onAction={redeem} confirm={`¿Canjear ${cost} créditos por un mes gratis?`}>
              Canjear un mes gratis
            </ActionButton>
          )}
          {done && <p className="success">{done}</p>}
        </section>

        <section className="card flex flex-col gap-3">
          <p className="text-sm font-bold text-muted uppercase">Tu enlace para invitar</p>
          <div className="flex gap-2">
            <input className="input font-mono text-xs" readOnly value={link} onFocus={(e) => e.target.select()} />
            <button
              type="button"
              className="btn shrink-0"
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              <Copy className="size-4" /> {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
          <a className="btn self-start" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
            <MessageCircle className="size-4" /> Compartir por WhatsApp
          </a>
          <ul className="list-disc pl-5 text-sm text-muted">
            <li>
              Ganas <b>{settings.referral_credits} créditos</b> por cada persona que crea su cuenta con tu enlace.
            </li>
            <li>
              Cada <b>{cost} créditos</b> valen un mes gratis{" "}
              {state.kind === "paid" ? "(Stripe lo descuenta de tu siguiente pago)." : "(30 días más en el mapa sin pagar)."}
            </li>
            <li>Solo cuentan las cuentas nuevas; tu código es {pro.ref_code}.</li>
          </ul>
        </section>
      </div>

      <h2 className="mt-8 mb-3">Movimientos</h2>
      {rows.length === 0 ? (
        <Empty title="Aún no tienes movimientos">Comparte tu enlace para empezar a ganar créditos.</Empty>
      ) : (
        <ul className="card divide-y divide-line p-0">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
              <div>
                <p className="font-semibold">{REASON[row.reason]}</p>
                <p className="text-xs text-muted">
                  {dateShort(row.created_at)}
                  {row.note && ` · ${row.note}`}
                </p>
              </div>
              <span className={`font-black ${row.amount > 0 ? "text-money" : "text-bad"}`}>
                {row.amount > 0 ? "+" : ""}
                {row.amount}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
