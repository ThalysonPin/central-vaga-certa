import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { db, nowIso } from "./db.js";
import { SESSION_DAYS, COOKIE_SECURE } from "./config.js";
import { ALL_PERMISSIONS, parsePermissions } from "./permissions.js";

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

/**
 * Acesso de um usuário: o cargo de sistema (Administrador) tem tudo; os outros têm as permissões do cargo
 * ou, quando definidas, as próprias.
 */
export function withAccess(row) {
  const isAdmin = Boolean(row.role_system);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role_id ? { id: row.role_id, name: row.role_name } : null,
    isAdmin,
    custom: !isAdmin && row.permissions != null,
    permissions: isAdmin ? ALL_PERMISSIONS : parsePermissions(row.permissions ?? row.role_permissions),
  };
}

export const ADMIN_SQL = `SELECT a.id, a.name, a.email, a.role_id, a.permissions, a.active, a.created_at,
    r.name AS role_name, r.system AS role_system, r.permissions AS role_permissions
  FROM admins a LEFT JOIN roles r ON r.id = a.role_id`;

export function currentAdmin(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  const row = db
    .prepare(`${ADMIN_SQL} JOIN sessions s ON s.admin_id = a.id WHERE s.token = ? AND s.expires_at > ? AND a.active = 1`)
    .get(token, nowIso());
  return row ? withAccess(row) : null;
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
