
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import nodemailer from "nodemailer";

import PDFDocument from "pdfkit";

import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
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
  return NextResponse.json(
    { ok: false, error: message },
    { status }
  );
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char]!
  );
}

async function createApplicationPdf(member: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 50,
      info: {
        Title: "SIGMA Society Membership Application",
        Author: "SIGMA Society",
      },
    });

    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fillColor("#800f2f")
      .fontSize(23)
      .font("Helvetica-Bold")
      .text("SIGMA Society");

    doc.moveDown(0.4);

    doc.fillColor("#555555")
      .fontSize(11)
      .font("Helvetica")
      .text("Membership Application Copy");

    doc.moveDown(1);

    doc.strokeColor("#800f2f")
      .moveTo(50, doc.y)
      .lineTo(545, doc.y)
      .stroke();

    doc.moveDown(1);

    doc.fillColor("#800f2f")
      .fontSize(15)
      .font("Helvetica-Bold")
      .text("Applicant Information");

    doc.moveDown(0.7);

    const fields = [
      ["Full name", member.full_name],
      ["Student ID number", member.student_id],
      ["Gender", member.gender],
      ["Program / course", member.program],
      ["Year level", member.year_level],
      ["Section", member.section || "Not provided"],
      ["Mobile number", member.phone || "Not provided"],
      ["Email address", member.email],
      ["Membership ID", member.id_code],
      [
        "Application date",
        member.created_at
          ? new Date(member.created_at).toLocaleString("en-PH", {
              timeZone: "Asia/Manila",
            })
          : "Not available",
      ],
    ];

    for (const [label, value] of fields) {
      if (doc.y > 730) {
        doc.addPage();
      }

      const startY = doc.y;

      doc.fillColor("#777777")
        .font("Helvetica")
        .fontSize(10)
        .text(label, 50, startY, { width: 155 });

      doc.fillColor("#222222")
        .font("Helvetica-Bold")
        .fontSize(10)
        .text(String(value ?? ""), 210, startY, { width: 330 });

      doc.moveDown(0.9);
    }

    doc.moveDown(2);

    doc.fillColor("#800f2f")
      .fontSize(12)
      .font("Helvetica-Bold")
      .text("Application Confirmation");

    doc.moveDown(0.5);

    doc.fillColor("#555555")
      .fontSize(10)
      .font("Helvetica")
      .text(
        "This document is a copy of the information submitted " +
        "through the SIGMA Society membership registration form."
      );

    doc.moveDown(1);

    doc.text("SIGMA Society · Statistical Innovation and Growth " +
      "in Mathematical Advancement Society");

    doc.end();
  });
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`membership-email:${ip}`);

    if (!rate.ok) {
      return jsonError(
        "Too many email requests. Please try again later.",
        429
      );
    }

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      return jsonError("Email service is not configured.", 500);
    }

    const secret = process.env.MEMBERSHIP_EMAIL_SECRET;

    if (!secret || secret.length < 32) {
      return jsonError("Email security is not configured.", 500);
    }

    const body = await req.json();

    const { memberId, emailToken, idPngDataUrl } = body;

    if (
      typeof memberId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(memberId) ||
      typeof emailToken !== "string" ||
      !/^[0-9a-f]{64}$/i.test(emailToken) ||
      typeof idPngDataUrl !== "string"
    ) {
      return jsonError("Invalid email request.", 400);
    }

    const expected = createHmac("sha256", secret)
      .update(memberId)
      .digest();

    const supplied = Buffer.from(emailToken, "hex");

    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      return jsonError("Invalid registration verification.", 403);
    }

    // Validate the generated ID image.
    const match = idPngDataUrl.match(
      /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/
    );

    if (!match) {
      return jsonError("Invalid membership ID image.", 400);
    }

    const idImage = Buffer.from(match[1], "base64");

    if (
      idImage.length > 3 * 1024 * 1024 ||
      idImage.length < 8 ||
      idImage.subarray(0, 8).toString("hex") !==
        "89504e470d0a1a0a"
    ) {
      return jsonError("Invalid membership ID image.", 400);
    }

    // Retrieve the official saved member record.
    const supabase = getSupabaseAdmin();

    const { data: member, error } = await supabase
      .from("members")
      .select(
        "id, id_code, full_name, student_id, gender, program, year_level, section, phone, email, photo_url, created_at"
      )
      .eq("id", memberId)
      .single();

    if (error || !member) {
      return jsonError("Membership record not found.", 404);
    }

    // Generate the complete application PDF.
    const pdf = await createApplicationPdf(member);

    const safeName = member.full_name
      .replace(/[^a-z0-9_-]/gi, "_")
      .slice(0, 60);

    const answerRows = [
      ["Full name", member.full_name],
      ["Student ID number", member.student_id],
      ["Gender", member.gender],
      ["Program / course", member.program],
      ["Year level", member.year_level],
      ["Section", member.section || "Not provided"],
      ["Mobile number", member.phone || "Not provided"],
      ["Email address", member.email],
      ["Membership ID", member.id_code],
    ];

    const rows = answerRows.map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px;border:1px solid #e5d9dc;color:#777;">
            ${escapeHtml(label)}
          </td>
          <td style="padding:10px;border:1px solid #e5d9dc;font-weight:600;">
            ${escapeHtml(value)}
          </td>
        </tr>
      `
    ).join("");

    await transporter.sendMail({
      from: `"SIGMA Society" <${process.env.EMAIL_USER}>`,
      to: member.email,
      subject: "Your SIGMA Society Membership ID is Ready!",
      text: [
        `Welcome, ${member.full_name}!`,
        "",
        "Your SIGMA Society membership application has been received and your membership ID is ready.",
        "",
        "Your Application Details",
        ...answerRows.map(([label, value]) => `${label}: ${value}`),
        "",
        "We have attached a copy of your membership application (PDF) and your personalized membership ID (PNG). Please keep these for your records.",
        "",
        "Thank you for becoming part of SIGMA Society.",
      ].join("\n"),

      html: `
        <div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#333;">

          <div style="background:#800f2f;padding:25px;text-align:center;">
            <h1 style="color:white;margin:0;">SIGMA Society</h1>
            <p style="color:#f5dce2;margin:8px 0 0;">
              Membership Registration
            </p>
          </div>

          <div style="padding:25px;">

            <h2 style="color:#800f2f;">
              Welcome, ${escapeHtml(member.full_name)}!
            </h2>

            <p>
              Your membership application has been successfully
              received. Your SIGMA Society membership ID is ready.
            </p>

            <h3 style="color:#800f2f;">Your Application Details</h3>

            <table style="width:100%;border-collapse:collapse;">
              ${rows}
            </table>

            <p style="margin-top:25px;">
              We have attached two files to this email:
            </p>

            <ul>
              <li>Your complete membership application PDF.</li>
              <li>Your personalized SIGMA membership ID PNG.</li>
            </ul>

            <p>
              Please keep these attachments for your records.
            </p>

            <p>
              Thank you for becoming part of SIGMA Society!
            </p>

            <p style="color:#800f2f;font-weight:bold;">
              SIGMA Society
            </p>

          </div>
        </div>
      `,

      attachments: [
        {
          filename: `SIGMA-Application-${safeName}.pdf`,
          content: pdf,
          contentType: "application/pdf",
        },
        {
          filename: `SIGMA-ID-${member.id_code}.png`,
          content: idImage,
          contentType: "image/png",
        },
      ],
    });

    return NextResponse.json({
      ok: true,
      message: "Membership confirmation email sent.",
    });

  } catch (error) {
    console.error("Membership email error:", error);
    const message = error instanceof Error ? error.message : "Unknown email error";
    return jsonError(
      `Your registration was saved, but the confirmation email could not be sent. (${message})`,
      500
    );
  }
}
