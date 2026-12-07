import { NextResponse } from "next/server";
import { z } from "zod";
import { getContact } from "@/lib/config";
import "@/lib/env";
import { rateLimitByIp } from "@/lib/rate-limit";

const schema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email().max(200),
  message: z.string().min(1).max(5000),
});

export async function POST(request: Request) {
  const limited = rateLimitByIp(request, "contact");
  if (limited) return limited;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const { name, email, message } = parsed.data;

  const apiKey = process.env.MAILGUN_API_KEY;
  const domain = process.env.MAILGUN_DOMAIN;
  if (!apiKey || !domain) {
    return NextResponse.json(
      { error: "Email service not configured — the client falls back to mailto." },
      { status: 501 }
    );
  }

  try {
    const res = await fetch(`https://api.mailgun.net/v3/${domain}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`api:${apiKey}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        from: `Portfolio <sender@${domain}>`,
        reply_to: email,
        to: getContact().email,
        subject: `New contact from ${name}`,
        text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
      }).toString(),
      cache: "no-store",
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("Mailgun error", res.status, detail);
      return NextResponse.json({ error: "Failed to send email" }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Mailgun fetch failed", error);
    return NextResponse.json({ error: "Failed to send email" }, { status: 502 });
  }
}
