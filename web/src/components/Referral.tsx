"use client";

import { useEffect } from "react";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

const KEY = "akos_ref";

/**
 * Invitaciones de profesionales: el enlace trae ?ref=CODIGO. Se guarda en el navegador y, cuando hay sesión
 * (cuenta nueva o recién entrada), se manda una vez a claim_referral, que da los créditos al profesional.
 */
export function Referral() {
  const { session } = useSession();

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("ref")?.trim();
    if (code && /^[A-Za-z0-9]{4,12}$/.test(code)) localStorage.setItem(KEY, code.toUpperCase());
  }, []);

  useEffect(() => {
    const code = localStorage.getItem(KEY);
    if (!session || !code) return;
    void supabase()
      .rpc("claim_referral", { p_code: code })
      .then(({ error }) => {
        if (!error) localStorage.removeItem(KEY);
      });
  }, [session]);

  return null;
}
