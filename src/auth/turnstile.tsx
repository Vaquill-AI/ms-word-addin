/**
 * Cloudflare Turnstile for the email + password form, switched by
 * `config.turnstileSiteKey`. Supabase Auth refuses a password sign-in without a
 * token once CAPTCHA protection is on. Google sign-in is not affected.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { config } from "@/config";

export const CAPTCHA_FAILED_MESSAGE =
  "The security check did not go through. Reload the add-in or use Google sign-in.";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** Longest wait for the script, and for a token when no click is being asked for. */
const WAIT_MS = 10_000;

interface TurnstileApi {
  render: (container: HTMLElement, options: Record<string, unknown>) => string | undefined;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      scriptPromise = null; // the next form to mount tries again
      reject(new Error("Turnstile did not load"));
    };
    const timer = setTimeout(fail, WAIT_MS);
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      if (!window.turnstile) return fail();
      clearTimeout(timer);
      resolve(window.turnstile);
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Put `captcha` inside the form, send the sign-in through `withCaptcha`, and show
 * CAPTCHA_FAILED_MESSAGE while `captchaFailed` is true.
 *
 * With an empty site key nothing renders, no script loads and the call gets no
 * token. The widget stays out of the layout unless Cloudflare asks for a click.
 * A token works once, so the widget is reset after every attempt. If no token can
 * be had, the call still goes out: Supabase is what enforces it.
 */
export function useTurnstile() {
  const siteKey = config.turnstileSiteKey;
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [interactive, setInteractive] = useState(false);
  const [captchaFailed, setCaptchaFailed] = useState(false);
  const widgetId = useRef<string | undefined>(undefined);
  const token = useRef<string | undefined>(undefined);
  const hasFailed = useRef(false);
  const needsClick = useRef(false);
  const waiting = useRef<Array<(value?: string) => void>>([]);

  const settle = useCallback((value?: string) => {
    for (const resolve of waiting.current.splice(0)) resolve(value);
  }, []);

  const showFailure = useCallback(
    (value: boolean) => {
      hasFailed.current = value;
      setCaptchaFailed(value);
      if (value) {
        token.current = undefined;
        settle();
      }
    },
    [settle],
  );

  const askForClick = useCallback((value: boolean) => {
    needsClick.current = value;
    setInteractive(value);
  }, []);

  useEffect(() => {
    if (!siteKey || !container) return;
    let gone = false;
    loadTurnstile()
      .then((turnstile) => {
        if (gone) return;
        widgetId.current = turnstile.render(container, {
          sitekey: siteKey,
          appearance: "interaction-only",
          // The form is at most 280px wide and the flexible widget needs 300px.
          size: "compact",
          callback: (value: string) => {
            token.current = value;
            showFailure(false);
            settle(value);
          },
          "expired-callback": () => {
            token.current = undefined;
          },
          "timeout-callback": () => settle(),
          "before-interactive-callback": () => askForClick(true),
          "error-callback": () => {
            showFailure(true);
            return true;
          },
        });
      })
      .catch(() => {
        if (!gone) showFailure(true);
      });

    return () => {
      gone = true;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = undefined;
      token.current = undefined;
      askForClick(false);
      showFailure(false);
      settle();
    };
  }, [siteKey, container, settle, showFailure, askForClick]);

  const nextToken = () =>
    new Promise<string | undefined>((resolve) => {
      if (token.current || hasFailed.current) {
        resolve(token.current);
        return;
      }
      const timer = setTimeout(() => {
        // Someone who is being asked to click gets as long as Turnstile allows.
        if (!needsClick.current) settle();
      }, WAIT_MS);
      waiting.current.push((value) => {
        clearTimeout(timer);
        resolve(value);
      });
    });

  async function withCaptcha<T>(call: (captchaToken?: string) => Promise<T>): Promise<T> {
    if (!siteKey) return call();
    const captchaToken = await nextToken();
    try {
      return await call(captchaToken);
    } finally {
      token.current = undefined;
      if (widgetId.current) {
        askForClick(false);
        showFailure(false);
        window.turnstile?.reset(widgetId.current);
      }
    }
  }

  const captcha = siteKey ? (
    <div
      style={
        interactive
          ? { alignSelf: "center" }
          : { position: "absolute", pointerEvents: "none" }
      }
    >
      <div ref={setContainer} />
    </div>
  ) : null;

  return { captcha, captchaFailed, withCaptcha };
}
