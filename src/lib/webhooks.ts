import { createHmac, timingSafeEqual } from "crypto";
import type { SiteConfig } from "@/lib/types";

const PRIVATE_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1|\[::1\])/i;

export function isAllowedWebhookUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (!["http:", "https:"].includes(u.protocol)) return false;
    const host = u.hostname.toLowerCase();
    if (PRIVATE_HOST_RE.test(host) || host.endsWith(".local")) {
      return process.env.NODE_ENV !== "production";
    }
    return true;
  } catch {
    return false;
  }
}

export function webhookSigningSecret(): string | null {
  return (
    process.env.BULLE_WEBHOOK_SECRET ||
    process.env.BULLE_ADMIN_SECRET ||
    null
  );
}

export function signWebhookPayload(
  body: string,
  timestamp: string,
  secret: string
): string {
  return createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
}

export function verifyWebhookSignature(
  body: string,
  timestamp: string,
  signatureHeader: string,
  secret: string
): boolean {
  const provided = signatureHeader.replace(/^v1=/i, "").trim();
  const expected = signWebhookPayload(body, timestamp, secret);
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function dispatchWebhook(
  site: SiteConfig,
  payload: Record<string, unknown>
): Promise<void> {
  if (!site.webhookUrl) return;
  if (!isAllowedWebhookUrl(site.webhookUrl)) {
    console.error("[Bulle webhook] URL refusée:", site.webhookUrl);
    return;
  }

  const bodyObject = {
    siteKey: site.siteKey,
    siteName: site.name,
    at: new Date().toISOString(),
    ...payload,
  };
  const body = JSON.stringify(bodyObject);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Bulle-Timestamp": timestamp,
  };

  const secret = webhookSigningSecret();
  if (secret) {
    headers["X-Bulle-Signature"] = `v1=${signWebhookPayload(body, timestamp, secret)}`;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    await fetch(site.webhookUrl, {
      method: "POST",
      headers,
      body,
      signal: controller.signal,
    });
    clearTimeout(timeout);
  } catch (error) {
    console.error("[Bulle webhook]", error);
  }
}
