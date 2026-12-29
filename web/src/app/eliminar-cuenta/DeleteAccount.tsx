"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionButton } from "@/components/ui";
import { useSession } from "@/lib/session";
import { api, supabase } from "@/lib/supabase";

export function DeleteAccount() {
  const { session, loading } = useSession();
  const [done, setDone] = useState(false);

  if (done) return <p className="notice">Tu cuenta y sus datos se borraron.</p>;
  if (loading) return null;
  if (!session)
    return (
      <p>
        <Link className="font-semibold text-brand" href="/entrar?siguiente=%2Feliminar-cuenta">
          Inicia sesión
        </Link>{" "}
        y vuelve aquí para borrar tu cuenta.
      </p>
    );
  return (
    <div className="flex flex-col gap-3">
      <p>Sesión iniciada como {session.user.email}.</p>
      <ActionButton
        className="btn btn-danger self-start"
        confirm="¿Seguro que quieres borrar tu cuenta para siempre?"
        onAction={async () => {
          await api("/api/cuenta", {}, "DELETE");
          await supabase().auth.signOut();
          setDone(true);
        }}
      >
        Borrar mi cuenta
      </ActionButton>
    </div>
  );
}
