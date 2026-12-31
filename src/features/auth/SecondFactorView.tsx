import { type FormEvent, useState } from "react";
import { submitSecondFactorCode } from "@/auth/second-factor";
import { clearSession } from "@/auth/session";
import { Banner, Button, Field } from "@/ui/primitives";

/** Asks for the authenticator code, for accounts with two-factor sign-in turned on. */
export function SecondFactorView() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await submitSecondFactorCode(code); // the new session takes App past this screen
    } catch (err) {
      setError((err as Error).message || "Could not check the code. Try again.");
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <img src="/assets/logo-512.png" width={64} height={64} alt="" className="login__mark" />
      <h1 className="login__title">Two-factor sign-in</h1>
      {error && <Banner tone="danger">{error}</Banner>}
      <form className="login__form" onSubmit={onSubmit}>
        <Field label="Code from your authenticator app">
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            readOnly={busy}
          />
        </Field>
        <Button variant="primary" type="submit" loading={busy} disabled={busy || code.length !== 6} block>
          Continue
        </Button>
        <Button type="button" variant="ghost" onClick={clearSession} disabled={busy} block>
          Sign out
        </Button>
      </form>
      <p className="login__register small muted">
        Lost your authenticator? Write to support@vaquill.ai
      </p>
    </div>
  );
}
