"use client";

import { Suspense, useActionState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { login, type ActionState } from "@/app/actions";
import { GoogleSignInButton } from "@/app/GoogleSignInButton";
import { PasswordInput } from "@/app/PasswordInput";
import { createClient } from "@/lib/supabase/client";
import { trackPageView } from "@/lib/track";

const initialState: ActionState = { error: null };

function NextField() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  return next ? <input type="hidden" name="next" value={next} /> : null;
}

function SignupLink() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  return (
    <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} style={{ color: "var(--primary-dark)", fontWeight: 600 }}>
      Registrati
    </Link>
  );
}

function AccountDeletedBanner() {
  const searchParams = useSearchParams();
  if (searchParams.get("account_deleted") !== "1") return null;
  return (
    <div
      className="text-sm rounded-lg px-3 py-2 mb-3"
      style={{ background: "color-mix(in srgb, var(--success) 14%, transparent)", color: "var(--success)" }}
    >
      Il tuo account è stato eliminato. Namasté.
    </div>
  );
}

// Chi tocca "Calendario" dalla copertina arriva qui: gli si dice perché.
function MembersOnlyNote() {
  const next = useSearchParams().get("next");
  if (!next || !/^\/(area\/)?calendario/.test(next)) return null;
  return (
    <div className="rounded-lg px-3 py-2.5 mb-4" style={{ fontSize: 14, lineHeight: 1.45, background: "var(--subtle)", color: "var(--primary-dark)" }}>
      Il calendario è riservato a chi è iscritto. Accedi, oppure registrati per vedere gli orari e prenotare.
    </div>
  );
}

function OAuthErrorBanner() {
  const searchParams = useSearchParams();
  if (searchParams.get("error") !== "oauth") return null;
  return (
    <div
      className="text-sm rounded-lg px-3 py-2 mb-3"
      style={{ background: "color-mix(in srgb, var(--danger) 14%, transparent)", color: "var(--danger)" }}
    >
      Accesso con Google non riuscito. Riprova.
    </div>
  );
}

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(login, initialState);
  const supabase = useMemo(() => createClient(), []);
  useEffect(() => {
    trackPageView(supabase, "/login");
  }, [supabase]);

  return (
    <main className="flex-1 flex items-center justify-center p-5" style={{ background: "var(--bg)" }}>
      <div
        className="w-full p-6 rounded-2xl"
        style={{ maxWidth: 380, background: "var(--card)", border: "1px solid var(--border)" }}
      >
        <div className="mb-6 text-center">
          <div
            style={{ fontFamily: "var(--font-display)", fontSize: 28, fontWeight: 500, color: "var(--heading)" }}
          >
            ima yoga
          </div>
          <div style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Accedi al tuo account</div>
        </div>

        <Suspense fallback={null}>
          <MembersOnlyNote />
        </Suspense>
        <Suspense fallback={null}>
          <AccountDeletedBanner />
        </Suspense>
        <Suspense fallback={null}>
          <OAuthErrorBanner />
        </Suspense>

        <div className="mb-4">
          <GoogleSignInButton label="Accedi con Google" />
        </div>
        <div className="flex items-center gap-3 mb-4" style={{ color: "var(--ink-soft)" }}>
          <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
          <span style={{ fontSize: 12 }}>oppure</span>
          <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
        </div>

        <form action={formAction} className="flex flex-col gap-3">
          <Suspense fallback={null}>
            <NextField />
          </Suspense>
          <Field label="Email">
            <input type="email" name="email" required autoComplete="email" style={inputStyle} />
          </Field>
          <Field label="Password">
            <PasswordInput name="password" required autoComplete="current-password" style={inputStyle} />
          </Field>
          <div className="text-right -mt-1">
            <Link href="/forgot-password" className="inline-flex items-center min-h-10" style={{ fontSize: 13, color: "var(--ink-soft)" }}>
              Password dimenticata?
            </Link>
          </div>

          {state.error && (
            <div className="text-sm rounded-lg px-3 py-2" style={{ background: "color-mix(in srgb, var(--danger) 14%, transparent)", color: "var(--danger)" }}>
              {state.error}
            </div>
          )}

          <button
            type="submit"
            disabled={pending}
            className="mt-1 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: "var(--primary-fill)" }}
          >
            {pending ? "Accesso…" : "Accedi"}
          </button>
        </form>

        <div className="mt-4 text-center" style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>
          Non hai un account?{" "}
          <Suspense fallback={<Link href="/signup" style={{ color: "var(--primary-dark)", fontWeight: 600 }}>Registrati</Link>}>
            <SignupLink />
          </Suspense>
        </div>
        <div className="mt-2 text-center" style={{ fontSize: 11, color: "var(--ink-soft)" }}>
          <Link href="/privacy" style={{ color: "var(--ink-soft)", textDecoration: "underline" }}>
            Informativa Privacy
          </Link>
          {" · "}
          <Link href="/termini" style={{ color: "var(--ink-soft)", textDecoration: "underline" }}>
            Termini del servizio
          </Link>
        </div>
      </div>
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-soft)", marginBottom: 4 }}>{label}</div>
      {children}
    </label>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  border: "1px solid var(--border)",
  borderRadius: 9,
  padding: "10px 12px",
  fontSize: 16,
  background: "var(--bg)",
  color: "var(--ink)",
};
