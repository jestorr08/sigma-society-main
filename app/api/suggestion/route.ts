import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { checkRateLimit, getClientIp } from "@/lib/server/rateLimit";

export const runtime = "nodejs";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]!);
}

async function verifyGoogleCredential(credential: string, clientId: string) {
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
    { cache: "no-store" }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    aud?: string;
    email?: string;
    email_verified?: string;
    name?: string;
    exp?: string;
  };
  if (data.aud !== clientId) return null;
  if (data.email_verified !== "true" || !data.email) return null;
  if (data.exp && Number(data.exp) * 1000 < Date.now()) return null;
  return { email: data.email, name: data.name || "" };
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`suggestion:${ip}`, 3, 10 * 60 * 1000);
    if (!rate.ok) return jsonError("Too many messages. Please try again later.", 429);

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      return jsonError("Message service is not configured.", 500);
    }
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) return jsonError("Google sign-in is not configured.", 500);

    const body = await req.json().catch(() => null);
    const credential = String(body?.credential ?? "");
    const message = String(body?.message ?? "").trim().slice(0, 2000);

    if (!credential) {
      return jsonError("Please sign in with your Google account first to send a message.", 401);
    }
    const user = await verifyGoogleCredential(credential, clientId);
    if (!user) return jsonError("Google sign-in expired or invalid. Please sign in again.", 401);
    if (message.length < 3) return jsonError("Please enter a message.", 400);

    const safe = escapeHtml(message).replace(/\n/g, "<br>");
    await transporter.sendMail({
      from: `"SIGMA Website" <${process.env.EMAIL_USER}>`,
      to: process.env.EMAIL_USER,
      replyTo: user.email,
      subject: `Website message from ${user.name || user.email}`,
      text: `New suggestion/message from the SIGMA Society website.\n\nFrom: ${user.name ? `${user.name} <${user.email}>` : user.email}\n\n${message}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#333;">
        <h2 style="color:#800f2f;margin-bottom:8px;">New website message</h2>
        <p style="margin:0 0 8px;color:#666;">Sent from the SIGMA Society website footer.</p>
        <p style="margin:0 0 16px;color:#333;">From: <b>${escapeHtml(user.name ? `${user.name} <${user.email}>` : user.email)}</b> (signed in with Google)</p>
        <div style="padding:16px;border:1px solid #e5d9dc;border-radius:10px;background:#fff;">${safe}</div>
      </div>`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Suggestion email error:", error);
    return jsonError("Could not send your message. Please try again.", 500);
  }
}
