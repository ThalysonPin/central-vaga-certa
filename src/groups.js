import { db, nowIso } from "./db.js";
import { fetchGroups } from "./services/evolution.js";

const SYNC_MINUTES = 30;

/**
 * Atualiza a lista de grupos do WhatsApp. Grupo novo entra desligado: o administrador escolhe o que ele recebe.
 * prune: remove os grupos dos quais o número saiu. Só no botão Sincronizar: se a Evolution devolver uma lista
 * incompleta numa atualização automática, nenhum grupo perde as configurações.
 */
export async function syncGroups({ prune = false } = {}) {
  const groups = await fetchGroups();
  const upsert = db.prepare(
    `INSERT INTO wa_groups (jid, name, size, updated_at) VALUES (@jid, @name, @size, @now)
     ON CONFLICT(jid) DO UPDATE SET name = excluded.name, size = excluded.size, updated_at = excluded.updated_at`
  );
  db.transaction(() => {
    for (const g of groups) upsert.run({ ...g, now: nowIso() });
    if (!prune) return;
    const jids = new Set(groups.map((g) => g.jid));
    for (const row of db.prepare("SELECT jid FROM wa_groups").all()) {
      if (!jids.has(row.jid)) db.prepare("DELETE FROM wa_groups WHERE jid = ?").run(row.jid);
    }
  })();
}

export function startGroupSync() {
  // Sem Evolution configurada ou com o WhatsApp desconectado, tenta de novo no próximo ciclo.
  const tick = () => syncGroups().catch((err) => console.warn(`[grupos] ${err.message}`));
  setTimeout(tick, 30_000);
  setInterval(tick, SYNC_MINUTES * 60_000);
}
