import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { db, nowIso } from "./db.js";
import { SESSION_DAYS, COOKIE_SECURE } from "./config.js";

export const COOKIE_NAME = "cvc_session";

export function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

export function createSession(res, adminId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  db.prepare("INSERT INTO sessions (token, admin_id, expires_at) VALUES (?, ?, ?)").run(
    token,
    adminId,
    expires.toISOString()
  );
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: COOKIE_SECURE,
    expires,
  });
}

export function destroySession(req, res) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  res.clearCookie(COOKIE_NAME);
}

export function currentAdmin(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  return (
    db
      .prepare(
        `SELECT a.id, a.name, a.email FROM sessions s
         JOIN admins a ON a.id = s.admin_id
         WHERE s.token = ? AND s.expires_at > ?`
      )
      .get(token, nowIso()) || null
  );
}

export function requireAuth(req, res, next) {
  const admin = currentAdmin(req);
  if (!admin) return res.status(401).json({ error: "Sessão expirada. Faça login novamente." });
  req.admin = admin;
  next();
}

export function adminCount() {
  return db.prepare("SELECT COUNT(*) AS n FROM admins").get().n;
}

export function cleanupSessions() {
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(nowIso());
}
