import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  setSession: vi.fn(),
  getUser: vi.fn(),
  mfa: { challengeAndVerify: vi.fn() },
}));
vi.mock("./supabase", () => ({ getSupabase: () => ({ auth }) }));

import { submitSecondFactorCode } from "./second-factor";
import { needsSecondFactor, setSessionFromTokens } from "./session";

const token = (claims: object) => `h.${btoa(JSON.stringify(claims))}.s`;
const PASSWORD_ONLY = token({ aal: "aal1", app_metadata: { two_factor: true } });
const WITH_CODE = token({ aal: "aal2", app_metadata: { two_factor: true } });

const factor = (id: string, status = "verified", factor_type = "totp") => ({
  id,
  status,
  factor_type,
});
const refused = (code: string) => ({ data: null, error: Object.assign(new Error(code), { code }) });
const accepted = { data: { access_token: WITH_CODE, refresh_token: "r2" }, error: null };

beforeEach(async () => {
  vi.resetAllMocks();
  auth.setSession.mockImplementation(async ({ access_token, refresh_token }) => ({
    data: { session: { access_token, refresh_token, user: { id: "u1" } } },
    error: null,
  }));
  auth.getUser.mockResolvedValue({
    data: {
      user: {
        factors: [
          factor("unfinished", "unverified"),
          factor("codes", "verified", "recovery_code"),
          factor("phone"),
          factor("laptop"),
        ],
      },
    },
    error: null,
  });
  await setSessionFromTokens(PASSWORD_ONLY, "r1");
});

describe("two-factor sign-in", () => {
  it("is asked for only when the account has it on and no code was entered", async () => {
    expect(needsSecondFactor()).toBe(true);
    await setSessionFromTokens(token({ aal: "aal1", app_metadata: {} }), "r1");
    expect(needsSecondFactor()).toBe(false);
    await setSessionFromTokens("not-a-token", "r1");
    expect(needsSecondFactor()).toBe(false);
  });

  it("accepts a code from any of the account's authenticators", async () => {
    auth.mfa.challengeAndVerify
      .mockResolvedValueOnce(refused("mfa_verification_failed"))
      .mockResolvedValueOnce(accepted);
    await submitSecondFactorCode("123456");
    expect(auth.mfa.challengeAndVerify.mock.calls.map(([args]) => args.factorId)).toEqual([
      "phone",
      "laptop",
    ]);
    expect(needsSecondFactor()).toBe(false);
  });

  it("keeps asking after a wrong code", async () => {
    auth.mfa.challengeAndVerify.mockResolvedValue(refused("mfa_verification_failed"));
    await expect(submitSecondFactorCode("000000")).rejects.toThrow("That code is not correct.");
    expect(needsSecondFactor()).toBe(true);
  });

  it("stops at any other error, such as too many attempts", async () => {
    auth.mfa.challengeAndVerify.mockResolvedValue(refused("over_request_rate_limit"));
    await expect(submitSecondFactorCode("000000")).rejects.toThrow("over_request_rate_limit");
    expect(auth.mfa.challengeAndVerify).toHaveBeenCalledTimes(1);
  });
});
