"use client";

import { useEffect } from "react";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

const KEY = "akos_ref";

/**
 * Enlace de invitación (?ref=CÓDIGO): guarda el código y, cuando hay sesión, le dice a la base quién invitó a esta cuenta
 * (claim_referral solo cuenta cuentas nuevas y una sola vez). Después lo borra.
 */
export function ReferralCapture() {
  const { session } = useSession();

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("ref")?.trim();
    if (code && /^[A-Za-z0-9]{4,12}$/.test(code)) localStorage.setItem(KEY, code.toUpperCase());
  }, []);

  useEffect(() => {
    if (!session) return;
    const code = localStorage.getItem(KEY);
    if (!code) return;
    void supabase()
      .rpc("claim_referral", { p_code: code })
      .then(({ error }) => {
        // Un error de red se vuelve a intentar en la siguiente visita; lo demás (código no válido, cuenta vieja) ya no.
        if (!error || !/fetch|network/i.test(error.message)) localStorage.removeItem(KEY);
      });
  }, [session]);

  return null;
}
