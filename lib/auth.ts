import crypto from "node:crypto";
import { cookies } from "next/headers";

export const ORG_COOKIE_NAME = "pb_org_session";
export const GUEST_COOKIE_NAME = "pb_guest_token";
export const ADMIN_COOKIE_NAME = "pb_admin_session";

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getAuthSecret(): string {
  const envSecret = process.env.AUTH_SECRET?.trim();
  if (envSecret) return envSecret;
  // Deterministic dev fallback so local development works before AUTH_SECRET is set
  return "pickleball-queue-dev-secret-change-in-production";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

interface OrgTokenPayload {
  orgId: string;
  exp: number;
}

export function signOrgToken(orgId: string): string {
  const payload: OrgTokenPayload = {
    orgId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyOrgToken(token: string): OrgTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as OrgTokenPayload;
    if (!parsed.orgId || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getAuthenticatedOrgId(): Promise<string | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ORG_COOKIE_NAME)?.value;
  if (!raw) return null;
  const verified = verifyOrgToken(raw);
  return verified?.orgId ?? null;
}

export async function getOrCreateGuestToken(): Promise<{
  token: string;
  isNew: boolean;
}> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_COOKIE_NAME)?.value;
  if (existing && existing.length >= 16) {
    return { token: existing, isNew: false };
  }
  return { token: crypto.randomUUID(), isNew: true };
}

export function generateSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "club"}-${suffix}`;
}

export function deriveOrgNameFromEmail(email: string): string {
  const local = email.split("@")[0] || "Pickleball Club";
  const cleaned = local
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
  return cleaned ? `${cleaned} Club` : "Pickleball Club";
}

export function generateShareToken(): string {
  return crypto.randomBytes(8).toString("base64url");
}

interface AdminTokenPayload {
  role: "admin";
  exp: number;
}

export function isAdminPasswordConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD?.trim());
}

export function verifyAdminPassword(candidate: string): boolean {
  const configured = process.env.ADMIN_PASSWORD?.trim();
  if (!configured || !candidate) return false;
  const candidateDigest = crypto
    .createHash("sha256")
    .update(candidate)
    .digest();
  const configuredDigest = crypto
    .createHash("sha256")
    .update(configured)
    .digest();
  return crypto.timingSafeEqual(candidateDigest, configuredDigest);
}

export function signAdminToken(): string {
  const payload: AdminTokenPayload = {
    role: "admin",
    exp: Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(`admin:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAdminToken(token: string): boolean {
  if (!isAdminPasswordConfigured()) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(`admin:${encoded}`)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as AdminTokenPayload;
    if (parsed.role !== "admin" || !parsed.exp) return false;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function isAuthenticatedAdmin(): Promise<boolean> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!raw) return false;
  return verifyAdminToken(raw);
}
