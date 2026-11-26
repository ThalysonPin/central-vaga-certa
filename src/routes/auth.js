import { Router } from "express";
import { db } from "../db.js";
import {
  adminCount,
  createSession,
  currentAdmin,
  destroySession,
  hashPassword,
  verifyPassword,
} from "../auth.js";

const router = Router();

// Proteção simples contra força bruta: 10 tentativas por IP a cada 15 minutos.
const attempts = new Map();
function tooManyAttempts(ip) {
  const now = Date.now();
  const entry = attempts.get(ip) || { count: 0, since: now };
  if (now - entry.since > 15 * 60_000) {
    entry.count = 0;
    entry.since = now;
  }
  entry.count++;
  attempts.set(ip, entry);
  return entry.count > 10;
}

function validateAdmin({ name, email, password }) {
  if (!name || !String(name).trim()) return "Informe o nome.";
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return "Informe um e-mail válido.";
  if (!password || String(password).length < 8) return "A senha deve ter pelo menos 8 caracteres.";
  return null;
}

router.get("/state", (req, res) => {
  res.json({ needsSetup: adminCount() === 0, admin: currentAdmin(req) });
});

router.post("/setup", (req, res) => {
  if (adminCount() > 0) return res.status(403).json({ error: "O sistema já foi configurado." });
  const error = validateAdmin(req.body || {});
  if (error) return res.status(400).json({ error });
  const { name, email, password } = req.body;
  const info = db
    .prepare("INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)")
    .run(name.trim(), email.trim(), hashPassword(password));
  createSession(res, info.lastInsertRowid);
  res.json({ ok: true });
});

router.post("/login", (req, res) => {
  if (tooManyAttempts(req.ip)) {
    return res.status(429).json({ error: "Muitas tentativas. Aguarde alguns minutos." });
  }
  const { email, password } = req.body || {};
  const admin = db.prepare("SELECT * FROM admins WHERE email = ?").get(String(email || "").trim());
  if (!admin || !verifyPassword(String(password || ""), admin.password_hash)) {
    return res.status(401).json({ error: "E-mail ou senha incorretos." });
  }
  attempts.delete(req.ip);
  createSession(res, admin.id);
  res.json({ ok: true });
});

router.post("/logout", (req, res) => {
  destroySession(req, res);
  res.json({ ok: true });
});

export { validateAdmin };
export default router;
