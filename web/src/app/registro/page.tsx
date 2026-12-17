"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { Spinner } from "@/components/ui";
import { safeNext } from "@/lib/format";
import { authErrorMessage, supabase } from "@/lib/supabase";

/**
 * Una sola cuenta: el usuario agenda y, si quiere, crea después su perfil profesional.
 */
function SignUp() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("siguiente"));
  const [form, setForm] = useState({ full_name: "", phone: "", email: "", password: "", terms: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.terms) return setError("Acepta los términos y el aviso de privacidad para continuar.");
    if (form.password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    setBusy(true);
    setError("");
    const { data, error } = await supabase().auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        data: { full_name: form.full_name.trim(), phone: form.phone.trim(), terms: true },
        emailRedirectTo: `${window.location.origin}${next}`,
      },
    });
    setBusy(false);
    if (error) return setError(authErrorMessage(error));
    if (data.session) router.replace(next);
    else setSent(true);
  }

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  if (sent)
    return (
      <main className="mx-auto max-w-sm px-4 py-12">
        <div className="card">
          <h1>Revisa tu correo</h1>
          <p className="mt-2 text-sm text-muted">Te enviamos un enlace a {form.email} para confirmar tu cuenta.</p>
        </div>
      </main>
    );

  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <h1>Crear cuenta</h1>
      <p className="mt-1 text-sm text-muted">Para agendar citas con profesionales cerca de ti.</p>
      <form onSubmit={submit} className="card mt-6 flex flex-col gap-3">
        <label className="label">
          Nombre
          <input className="input" required autoComplete="name" value={form.full_name} onChange={set("full_name")} />
        </label>
        <label className="label">
          Teléfono
          <input className="input" type="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} />
        </label>
        <label className="label">
          Correo
          <input className="input" type="email" required autoComplete="email" value={form.email} onChange={set("email")} />
        </label>
        <label className="label">
          Contraseña
          <input className="input" type="password" required autoComplete="new-password" value={form.password} onChange={set("password")} />
        </label>
        <label className="flex items-start gap-2 text-xs text-muted">
          <input type="checkbox" checked={form.terms} onChange={set("terms")} className="mt-0.5" />
          <span>
            Acepto los <Link href="/terminos" className="underline">términos</Link> y el{" "}
            <Link href="/privacidad" className="underline">aviso de privacidad</Link>.
          </span>
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          Crear cuenta
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        ¿Ya tienes cuenta?{" "}
        <Link className="font-semibold text-brand" href={`/entrar?siguiente=${encodeURIComponent(next)}`}>
          Entrar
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
        <SignUp />
      </Suspense>
    </>
  );
}
