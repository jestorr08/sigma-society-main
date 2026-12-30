import "server-only";

type VerifyResult = { success: boolean; "error-codes"?: string[] };

export async function verifyTurnstileToken(token: string, remoteip?: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    return { ok: true as const, skipped: true as const };
  }
  if (!token) {
    return { ok: false as const, error: "Spam protection check failed. Please try again." };
  }

  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", token);
  if (remoteip && remoteip !== "unknown") body.set("remoteip", remoteip);

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });

  if (!res.ok) {
    return { ok: false as const, error: "Could not verify spam protection. Please try again." };
  }

  const data = (await res.json()) as VerifyResult;
  if (!data.success) {
    return { ok: false as const, error: "Spam protection check failed. Please try again." };
  }
  return { ok: true as const };
}
