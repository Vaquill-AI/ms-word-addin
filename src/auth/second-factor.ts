import { setSessionFromTokens } from "./session";
import { getSupabase } from "./supabase";

/**
 * Finish a two-factor sign-in: check the code from the person's authenticator app and swap the
 * session for the one Supabase returns. Until then the backend refuses every request (see
 * needsSecondFactor in ./session). Throws with the message to show.
 *
 * Every authenticator on the account is tried, since the person knows which app they opened
 * and we do not. Factors are read from the user and not from mfa.listFactors(), which throws
 * as soon as an account has a factor type the installed client does not know.
 */
export async function submitSecondFactorCode(code: string): Promise<void> {
  const { auth } = getSupabase();
  const { data, error } = await auth.getUser();
  if (error) throw error;
  const authenticators = (data.user.factors ?? []).filter(
    (f) => f.factor_type === "totp" && f.status === "verified",
  );

  for (const { id } of authenticators) {
    const result = await auth.mfa.challengeAndVerify({ factorId: id, code });
    if (result.data) {
      await setSessionFromTokens(result.data.access_token, result.data.refresh_token);
      return;
    }
    if (result.error.code !== "mfa_verification_failed") throw result.error;
  }
  throw new Error("That code is not correct.");
}
