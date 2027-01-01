import { NextResponse } from "next/server";
import { createHmac, randomUUID } from "crypto";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { checkRateLimit, getClientIp } from "@/lib/server/rateLimit";
import { verifyTurnstileToken } from "@/lib/server/turnstile";
import { ALLOWED_PHOTO_TYPES, MAX_PHOTO_BYTES, parseRegistrationInput } from "@/lib/server/registration";

export const runtime = "nodejs";

function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(`register:${ip}`);
  if (!rate.ok) {
    return jsonError("Too many registration attempts. Please wait a few minutes and try again.", 429, { retryAfter: rate.retryAfter });
  }

  const emailSecret = process.env.MEMBERSHIP_EMAIL_SECRET;

if (!emailSecret || emailSecret.length < 32) {
  return jsonError(
    "Registration email security is not configured.",
    500
  );
}

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError("Invalid form submission.", 400);
  }

  const parsed = parseRegistrationInput(form);
  // Honeypot: silently accept to avoid teaching bots.
  if (parsed.honeypot) {
    return NextResponse.json({ ok: true, ignored: true });
  }
  if (!parsed.ok || !parsed.photo) {
    return jsonError(parsed.errors[0] || "Please check your details and try again.", 400);
  }

  const turnstile = await verifyTurnstileToken(parsed.turnstileToken, ip);
  if (!turnstile.ok) {
    return jsonError(turnstile.error, 400);
  }

  let supabase;
  try {
    supabase = getSupabaseAdmin();
  } catch {
    return jsonError("Registration is temporarily unavailable. Missing server Supabase configuration.", 500);
  }

  const { data: settings, error: settingsError } = await supabase
    .from("site_settings")
    .select("membership_open")
    .eq("id", 1)
    .single();

  if (!settingsError && settings && settings.membership_open === false) {
    return jsonError("Registration has just been closed.", 403);
  }

  const { data: byId, error: byIdError } = await supabase
    .from("members")
    .select("id")
    .eq("student_id", parsed.input.student_id)
    .maybeSingle();
  if (byIdError) {
    return jsonError("Could not verify registration details. Please try again.", 500);
  }

  const { data: byName, error: byNameError } = await supabase
    .from("members")
    .select("id")
    .ilike("full_name", parsed.input.full_name)
    .maybeSingle();
  if (byNameError) {
    return jsonError("Could not verify registration details. Please try again.", 500);
  }

  if (byId && byName) {
    return jsonError("This name and student ID are already registered. You can't register with these credentials.", 409);
  }
  if (byId) {
    return jsonError("This student ID is already registered. You can't register with these credentials.", 409);
  }
  if (byName) {
    return jsonError("This name is already registered. You can't register with these credentials.", 409);
  }

  const photo = parsed.photo;
  if (!ALLOWED_PHOTO_TYPES.has(photo.type) || photo.size > MAX_PHOTO_BYTES) {
    return jsonError("Please upload a valid photo (max 2MB).", 400);
  }

  const id = randomUUID();
  const ext = ALLOWED_PHOTO_TYPES.get(photo.type) || "jpg";
  const path = `registrations/${new Date().getFullYear()}/${id}.${ext}`;
  const bytes = Buffer.from(await photo.arrayBuffer());

  const upload = await supabase.storage.from("member-photos").upload(path, bytes, {
    contentType: photo.type,
    upsert: false,
    cacheControl: "3600",
  });

  if (upload.error) {
    return jsonError("Could not upload your photo. Please try again.", 500);
  }

  const { data: publicUrlData } = supabase.storage.from("member-photos").getPublicUrl(path);
  const photo_url = publicUrlData.publicUrl;
  const id_code = `SIG-${new Date().getFullYear()}-${id.slice(0, 6).toUpperCase()}`;

  const { error: insertError } = await supabase.from("members").insert({
    id,
    id_code,
    full_name: parsed.input.full_name,
    student_id: parsed.input.student_id,
    gender: parsed.input.gender,
    program: parsed.input.program,
    year_level: parsed.input.year_level,
    section: parsed.input.section || null,
    phone: parsed.input.phone || null,
    email: parsed.input.email,
    photo_url,
    consent_at: new Date().toISOString(),
  });

  if (insertError) {
    // Best-effort cleanup for orphaned uploads.
    await supabase.storage.from("member-photos").remove([path]);
    if (insertError.code === "23505") {
      return jsonError("This student ID is already registered.", 409);
    }
    if (insertError.code === "42501") {
      return jsonError("Registration has just been closed.", 403);
    }
    return jsonError("Could not save your registration. Please try again.", 500);
  }

  return NextResponse.json({
    ok: true,

  
  email_token: createHmac("sha256", emailSecret)
    .update(id)
    .digest("hex"),


    member: {
      id,
      id_code,
      full_name: parsed.input.full_name,
      student_id: parsed.input.student_id,
      program: parsed.input.program,
      year_level: parsed.input.year_level,
      photo_url,
    },
  });
}
