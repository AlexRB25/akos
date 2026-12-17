"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { Spinner } from "@/components/ui";
import { safeNext } from "@/lib/format";
import { authErrorMessage, supabase, supabaseConfigured } from "@/lib/supabase";

function SignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("siguiente"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setError(authErrorMessage(error));
    router.replace(next);
  }

  async function reset() {
    if (!email.trim()) return setError("Escribe tu correo y vuelve a tocar «Olvidé mi contraseña».");
    const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/nueva-contrasena` });
    if (error) setError(authErrorMessage(error));
    else setInfo("Te enviamos un enlace para cambiar tu contraseña.");
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <h1>Entrar</h1>
      {!supabaseConfigured && <p className="notice mt-4">Falta configurar Supabase en .env.local.</p>}
      <form onSubmit={submit} className="card mt-6 flex flex-col gap-3">
        <label className="label">
          Correo
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="label">
          Contraseña
          <input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="error">{error}</p>}
        {info && <p className="success">{info}</p>}
        <button className="btn btn-primary" disabled={busy}>
          Entrar
        </button>
        <button type="button" className="text-xs text-muted underline" onClick={reset}>
          Olvidé mi contraseña
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        ¿No tienes cuenta?{" "}
        <Link className="font-semibold text-brand" href={`/registro?siguiente=${encodeURIComponent(next)}`}>
          Crear cuenta
        </Link>
      </p>
    </main>
  );
}

export default function Page() {
  return (
    <>
      <SiteHeader />
      <Suspense fallback={<Spinner />}>
        <SignIn />
      </Suspense>
    </>
  );
}
