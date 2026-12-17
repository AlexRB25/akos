"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { authErrorMessage, supabase } from "@/lib/supabase";

/** Destino del correo para cambiar contraseña: Supabase ya inició la sesión con el enlace. */
export default function NewPassword() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-sm px-4 py-12">
        <h1>Nueva contraseña</h1>
        <form
          className="card mt-6 flex flex-col gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (password.length < 8) return setError("Usa al menos 8 caracteres.");
            setBusy(true);
            const { error } = await supabase().auth.updateUser({ password });
            setBusy(false);
            if (error) setError(authErrorMessage(error));
            else router.replace("/panel");
          }}
        >
          <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary" disabled={busy}>
            Guardar
          </button>
        </form>
      </main>
    </>
  );
}
