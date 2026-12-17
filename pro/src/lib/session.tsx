"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, use, useCallback, useEffect, useState, type PropsWithChildren } from "react";
import { supabase } from "./supabase";
import type { Profile, Pro } from "./types";

type SessionState = {
  session: Session | null;
  profile: Profile | null;
  /** Perfil profesional del usuario (null si no tiene). */
  pro: Pro | null;
  loading: boolean;
  reload: () => Promise<void>;
};

const SessionContext = createContext<SessionState>({ session: null, profile: null, pro: null, loading: true, reload: async () => {} });

export const useSession = () => use(SessionContext);

export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [pro, setPro] = useState<Pro | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      setPro(null);
      return;
    }
    const db = supabase();
    const [me, mine] = await Promise.all([
      db.from("profiles").select("*").eq("id", userId).maybeSingle(),
      db.from("pros").select("*").eq("owner_id", userId).maybeSingle(),
    ]);
    setProfile((me.data as Profile | null) ?? null);
    setPro((mine.data as Pro | null) ?? null);
  }, []);

  useEffect(() => {
    // Se dispara al cargar con la sesión guardada y luego en cada entrada, salida y renovación.
    const { data } = supabase().auth.onAuthStateChange((_event, next) => {
      setSession(next);
      // Diferido: Supabase corre esto con su candado de sesión y una consulta adentro se quedaría esperando.
      setTimeout(() => void load(next?.user.id).finally(() => setLoading(false)), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  const reload = useCallback(() => load(session?.user.id), [load, session]);

  return <SessionContext value={{ session, profile, pro, loading, reload }}>{children}</SessionContext>;
}
