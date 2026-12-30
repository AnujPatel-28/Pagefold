import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getMeta, setMeta } from "./db.js";

const COOKIE = "pagefold_session";

function hashSecret(secret, salt) {
  return scryptSync(secret, salt, 32).toString("hex");
}

export function ensureOwnerSecret(db, config) {
  if (config.ownerSecret) {
    const salt = getMeta(db, "owner_salt") || randomBytes(16).toString("hex");
    setMeta(db, "owner_salt", salt);
    setMeta(db, "owner_hash", hashSecret(config.ownerSecret, salt));
    return { source: "env", secret: null };
  }

  const existingHash = getMeta(db, "owner_hash");
  const secretPath = join(config.dataDir, "owner-secret");
  if (existingHash && existsSync(secretPath)) {
    return { source: "file", secret: null };
  }

  const secret = randomBytes(18).toString("base64url");
  const salt = randomBytes(16).toString("hex");
  setMeta(db, "owner_salt", salt);
  setMeta(db, "owner_hash", hashSecret(secret, salt));
  writeFileSync(secretPath, `${secret}\n`, { mode: 0o600 });
  chmodSync(secretPath, 0o600);
  return { source: "generated", secret };
}

export function verifyOwnerSecret(db, secret) {
  const salt = getMeta(db, "owner_salt");
  const stored = getMeta(db, "owner_hash");
  if (!salt || !stored || typeof secret !== "string" || secret.length === 0) {
    return false;
  }
  const actual = Buffer.from(hashSecret(secret, salt), "hex");
  const expected = Buffer.from(stored, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function createSession(db, ttlMs) {
  const token = randomBytes(24).toString("hex");
  const now = Date.now();
  db.prepare("INSERT INTO sessions(token, created_at, expires_at) VALUES(?, ?, ?)").run(
    token,
    now,
    now + ttlMs,
  );
  return token;
}

export function readSession(db, token) {
  if (!token) return null;
  const row = db.prepare("SELECT token, expires_at FROM sessions WHERE token = ?").get(token);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  return row;
}

export function destroySession(db, token) {
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(value);
  }
  return out;
}

export function sessionCookie(token, maxAgeSec) {
  return `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`;
}

export function clearSessionCookie() {
  return `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

export function sessionFromRequest(req) {
  return parseCookies(req.headers.cookie)[COOKIE] || "";
}

export function fingerprint(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 12);
}

export { COOKIE };
