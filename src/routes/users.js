import { Router } from "express";
import { db } from "../db.js";
import { ADMIN_SQL, hashPassword, withAccess } from "../auth.js";
import { validateAdmin } from "./auth.js";
import { RESOURCES, SECTIONS, cleanPermissions, parsePermissions } from "../permissions.js";

// Usuários e cargos: só o Administrador chega aqui (access.js).
const router = Router();

const fail = (message, status = 400) => Object.assign(new Error(message), { status, expose: true });
const getRole = (id) => db.prepare("SELECT * FROM roles WHERE id = ?").get(id);
const unique = (message, run) => {
  try {
    return run();
  } catch (err) {
    throw String(err.message).includes("UNIQUE") ? fail(message, 409) : err;
  }
};

// --- Cargos ----------------------------------------------------------------
router.get("/roles", (req, res) => {
  const roles = db
    .prepare(
      `SELECT r.*, (SELECT COUNT(*) FROM admins a WHERE a.role_id = r.id) AS users
       FROM roles r ORDER BY r.system DESC, r.name COLLATE NOCASE`
    )
    .all();
  res.json({
    sections: SECTIONS,
    resources: RESOURCES,
    roles: roles.map((r) => ({ id: r.id, name: r.name, description: r.description, system: Boolean(r.system), users: r.users, permissions: parsePermissions(r.permissions) })),
  });
});

function roleData(body) {
  const name = String(body?.name || "").trim().slice(0, 60);
  if (!name) throw fail("Informe o nome do cargo.");
  const permissions = cleanPermissions(body.permissions);
  if (!permissions.length) throw fail("Escolha pelo menos um acesso para o cargo.");
  return { name, description: String(body.description || "").trim().slice(0, 200), permissions: JSON.stringify(permissions) };
}

router.post("/roles", (req, res) => {
  const data = roleData(req.body);
  const info = unique("Já existe um cargo com este nome.", () =>
    db.prepare("INSERT INTO roles (name, description, permissions) VALUES (@name, @description, @permissions)").run(data));
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

router.put("/roles/:id", (req, res) => {
  const role = getRole(req.params.id);
  if (!role) throw fail("Cargo não encontrado.", 404);
  if (role.system) throw fail("O cargo Administrador tem sempre acesso total e não pode ser alterado.", 409);
  const data = roleData(req.body);
  unique("Já existe um cargo com este nome.", () =>
    db.prepare("UPDATE roles SET name = @name, description = @description, permissions = @permissions WHERE id = @id").run({ ...data, id: role.id }));
  res.json({ ok: true });
});

router.delete("/roles/:id", (req, res) => {
  const role = getRole(req.params.id);
  if (!role) throw fail("Cargo não encontrado.", 404);
  if (role.system) throw fail("O cargo Administrador não pode ser excluído.", 409);
  const users = db.prepare("SELECT COUNT(*) AS n FROM admins WHERE role_id = ?").get(role.id).n;
  if (users) throw fail(`Este cargo tem ${users} usuário(s). Mude o cargo deles antes de excluir.`, 409);
  db.prepare("DELETE FROM roles WHERE id = ?").run(role.id);
  res.json({ ok: true });
});

// --- Usuários --------------------------------------------------------------
router.get("/admins", (req, res) => {
  res.json(
    db.prepare(`${ADMIN_SQL} ORDER BY a.active DESC, a.name COLLATE NOCASE`).all()
      .map((row) => ({ ...withAccess(row), active: Boolean(row.active), created_at: row.created_at }))
  );
});

/** Cargo e acesso próprio. permissions: null usa o do cargo; uma lista vale no lugar dele. */
function accessData(body) {
  const role = getRole(Number(body?.role_id));
  if (!role) throw fail("Escolha o cargo.");
  if (role.system || body.permissions == null) return { role_id: role.id, permissions: null };
  const permissions = cleanPermissions(body.permissions);
  if (!permissions.length) throw fail("Escolha pelo menos um acesso para o usuário.");
  return { role_id: role.id, permissions: JSON.stringify(permissions) };
}

router.post("/admins", (req, res) => {
  const error = validateAdmin(req.body || {});
  if (error) throw fail(error);
  const { name, email, password } = req.body;
  const info = unique("Já existe um usuário com este e-mail.", () =>
    db.prepare("INSERT INTO admins (name, email, password_hash, role_id, permissions) VALUES (@name, @email, @hash, @role_id, @permissions)")
      .run({ name: name.trim(), email: email.trim(), hash: hashPassword(password), ...accessData(req.body) }));
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

router.put("/admins/:id", (req, res) => {
  const user = db.prepare("SELECT * FROM admins WHERE id = ?").get(req.params.id);
  if (!user) throw fail("Usuário não encontrado.", 404);
  const body = req.body || {};
  const password = String(body.password || "");
  // A senha só muda quando uma nova é digitada
  const error = validateAdmin({ name: body.name, email: body.email, password: password || "sem-alteracao" });
  if (error) throw fail(error);
  const access = accessData(body);
  const active = body.active === false ? 0 : 1;
  const self = user.id === req.admin.id;
  // Garante que sempre reste um administrador: ninguém tira o próprio acesso
  if (self && (access.role_id !== user.role_id || !active)) throw fail("Você não pode mudar o próprio cargo nem desativar o próprio acesso.");
  if (self && password) throw fail("Para trocar a sua senha, use Minha conta.");
  unique("Já existe um usuário com este e-mail.", () =>
    db.prepare("UPDATE admins SET name = @name, email = @email, role_id = @role_id, permissions = @permissions, active = @active WHERE id = @id")
      .run({ name: String(body.name).trim(), email: String(body.email).trim(), ...access, active, id: user.id }));
  if (password) db.prepare("UPDATE admins SET password_hash = ? WHERE id = ?").run(hashPassword(password), user.id);
  // Senha trocada ou acesso desativado: encerra as sessões abertas da pessoa
  if (password || !active) db.prepare("DELETE FROM sessions WHERE admin_id = ?").run(user.id);
  res.json({ ok: true });
});

router.delete("/admins/:id", (req, res) => {
  if (Number(req.params.id) === req.admin.id) throw fail("Você não pode remover a si mesmo.");
  const info = db.prepare("DELETE FROM admins WHERE id = ?").run(req.params.id);
  if (!info.changes) throw fail("Usuário não encontrado.", 404);
  res.json({ ok: true });
});

export default router;
