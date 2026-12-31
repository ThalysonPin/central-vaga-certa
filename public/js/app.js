// Central TEDSP — painel administrativo (SPA sem build)
import { disablePush, enablePush, isStandalone, pushState, syncPush } from "./push.js";
import { burst, buzz, celebrate, isMuted, play, reducedMotion, setMuted, unlockSound } from "./effects.js";

// ------------------------------------------------------------------ utilidades
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  library: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  groups: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2A5 5 0 0 1 21.5 19"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  users: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v12h14V8M10 12h4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  sparkles: '<path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5M12 3v12"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  zap: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/>',
  wand: '<path d="M15 4V2M15 10V8M11 6H9M21 6h-2M18.4 3.6L17 5M18.4 8.4L17 7M3 21l12-12"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6M10 14L21 3"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  coins: '<circle cx="9" cy="9" r="6"/><path d="M15.9 9.6A6 6 0 1 1 9.6 15.9"/><path d="M9 6.5v5M7.5 8h2.2a1 1 0 0 1 0 2H8.3"/>',
  film: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4"/>',
  bolt: '<path d="M13 2L4.5 13H12l-1 9 8.5-11H12z"/>',
  bag: '<path d="M5 7h14l-1 13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
  tag: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13v1M15 13v1M9.5 17h5M2 13v2M22 13v2"/><circle cx="12" cy="3.5" r="1"/>',
  logout: '<path d="M10 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
  skip: '<path d="M4 17v-4a5 5 0 0 1 5-5h11"/><path d="M16 4l4 4-4 4"/>',
  cards: '<rect x="8" y="3" width="12" height="16" rx="2.5"/><path d="M8 6.5L5.4 7.2a2 2 0 0 0-1.4 2.4l2.6 9.6a2 2 0 0 0 2.4 1.4L12 19.8"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
  flame: '<path d="M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 .8-3.3 2-4.5.2 1.6 1 2.5 2 2.8C10 9 10.5 5.5 12 3z"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.5-3 8-7.5 9.5-4.5-1.5-7.5-5-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  share: '<path d="M12 15V3M8 6.5L12 3l4 3.5"/><path d="M7 10H5.5A1.5 1.5 0 0 0 4 11.5v8A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H17"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  link: '<path d="M10 14a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7"/><path d="M14 10a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;

// V de vaga que também é o check de certa; o ponto forma uma pessoa. O mesmo desenho está em public/logo.svg
const LOGO = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="17" fill="#ea580c"/><path d="M16 30l12.5 17L49 21" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="29" cy="20.5" r="5.5" fill="#fff"/></svg><span><span class="logo-pre">Central</span> <strong>TEDSP</strong></span>`;

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const fmtRelative = (iso) => {
  const diff = new Date(iso).getTime() - Date.now();
  const mins = Math.round(diff / 60000);
  if (Math.abs(mins) < 1) return "agora";
  const rtf = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
  if (Math.abs(mins) < 60) return rtf.format(mins, "minute");
  const hours = Math.round(mins / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
  return rtf.format(Math.round(hours / 24), "day");
};
const toLocalInput = (date) => {
  const d = new Date(date);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const imgUrl = (name) => (name ? `/uploads/${encodeURIComponent(name)}` : "");
const fmtUsd = (v, digits) => {
  const n = Number(v) || 0;
  const d = digits ?? (n > 0 && n < 0.1 ? 4 : 2);
  return `US$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
};
const fmtBrl = (v) => `R$ ${(Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtInt = (v) => (Number(v) || 0).toLocaleString("pt-BR");
const plural = (n, one, many) => `${fmtInt(n)} ${Number(n) === 1 ? one : many}`;
const fmtPct = (fraction) => `${(Number(fraction) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Renderiza a formatação do WhatsApp (*negrito*, _itálico_, ~riscado~, ```mono```). */
function waFormat(text) {
  return esc(text)
    .replace(/```([\s\S]+?)```/g, "<code>$1</code>")
    .replace(/(^|[\s(])\*(?!\s)([^*\n]+?)\*(?=[\s).,!?:;]|$)/gm, "$1<strong>$2</strong>")
    .replace(/(^|[\s(])_(?!\s)([^_\n]+?)_(?=[\s).,!?:;]|$)/gm, "$1<em>$2</em>")
    .replace(/(^|[\s(])~(?!\s)([^~\n]+?)~(?=[\s).,!?:;]|$)/gm, "$1<s>$2</s>");
}

function toast(message, type = "") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  $("#toasts").appendChild(el);
  setTimeout(() => el.remove(), type === "error" ? 7000 : 4000);
}

async function api(path, { method = "GET", body, form } = {}) {
  const opts = { method, headers: {} };
  if (form) opts.body = form;
  else if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, opts);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith("/auth/")) {
    state.admin = null;
    renderAuth();
    throw new Error(data.error || "Sessão expirada.");
  }
  if (!res.ok) throw Object.assign(new Error(data.error || `Erro ${res.status}`), { status: res.status, data });
  return data;
}

/** Executa uma ação mostrando carregamento no botão e erros em toast. */
async function withBusy(btn, fn, label) {
  const original = btn?.innerHTML;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="spin"></span>${label ? ` ${esc(label)}` : ""}`;
  }
  try {
    return await fn();
  } catch (err) {
    toast(err.message, "error");
    return undefined;
  } finally {
    if (btn && btn.isConnected) {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  }
}

function confirmDialog({ title, message, confirm = "Confirmar", danger = false }) {
  return new Promise((resolve) => {
    const m = openModal(
      `<div class="modal-head"><h2>${esc(title)}</h2></div>
       <div class="modal-body"><p style="margin:0">${esc(message)}</p></div>
       <div class="modal-foot">
         <button class="btn secondary" data-no>Voltar</button>
         <button class="btn ${danger ? "danger" : ""}" data-yes>${esc(confirm)}</button>
       </div>`,
      { narrow: true, onClose: () => resolve(false) }
    );
    $("[data-no]", m.el).onclick = () => m.close();
    $("[data-yes]", m.el).onclick = () => {
      resolve(true);
      m.close(true);
    };
  });
}

// ------------------------------------------------------------------ tags
const tagChip = (t, extra = "") => `<span class="tag-chip" ${extra}>${icon("tag")}${esc(t.name ?? t)}</span>`;

/**
 * Escolher tags: chips do que já está escolhido, campo para digitar (Enter ou vírgula) e as tags
 * existentes como sugestão. Resolve com a lista de nomes, ou null se cancelar.
 */
function tagDialog({ title, intro = "", initial = [], suggestions = [], confirm = "Salvar", allowEmpty = true }) {
  return new Promise((resolve) => {
    let chosen = [...initial];
    const m = openModal(
      `<div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
       <div class="modal-body">
         ${intro ? `<p class="muted small" style="margin:0 0 12px">${intro}</p>` : ""}
         <div class="tag-input" id="tg-box"><span id="tg-chosen"></span>
           <input id="tg-in" type="text" maxlength="30" placeholder="Digite uma tag e tecle Enter" autocomplete="off"></div>
         <div class="small muted" style="margin-top:6px">Ex.: CG, Campo Grande, Indústria. Use vírgula para separar várias.</div>
         <div id="tg-sugg" class="tag-sugg"></div>
       </div>
       <div class="modal-foot"><button class="btn secondary" data-close>Cancelar</button><button class="btn" id="tg-ok">${icon("check")}${esc(confirm)}</button></div>`,
      { narrow: true, onClose: () => resolve(null) }
    );
    const input = $("#tg-in", m.el);
    const has = (name) => chosen.some((c) => c.toLowerCase() === name.toLowerCase());
    const add = (raw) => {
      for (const part of String(raw).split(",")) {
        const name = part.replace(/^#+/, "").replace(/\s+/g, " ").trim().slice(0, 30);
        if (name && !has(name)) chosen.push(name);
      }
      draw();
    };
    function draw() {
      $("#tg-chosen", m.el).innerHTML = chosen
        .map((n, i) => `<span class="tag-chip on">${icon("tag")}${esc(n)}<button type="button" data-rm="${i}" aria-label="Tirar ${esc(n)}">×</button></span>`)
        .join("");
      $$("[data-rm]", m.el).forEach((b) => (b.onclick = () => { chosen.splice(Number(b.dataset.rm), 1); draw(); }));
      const left = suggestions.filter((n) => !has(n));
      $("#tg-sugg", m.el).innerHTML = left.length
        ? `<span class="small muted">Tags existentes:</span> ${left.map((n) => `<button type="button" class="tag-chip pick" data-pick="${esc(n)}">${icon("plus")}${esc(n)}</button>`).join("")}`
        : "";
      $$("[data-pick]", m.el).forEach((b) => (b.onclick = () => add(b.dataset.pick)));
    }
    input.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        add(input.value);
        input.value = "";
      } else if (e.key === "Backspace" && !input.value && chosen.length) {
        chosen.pop();
        draw();
      }
    };
    $("#tg-box", m.el).onclick = () => input.focus();
    $("#tg-ok", m.el).onclick = () => {
      if (input.value.trim()) add(input.value);
      if (!allowEmpty && !chosen.length) return toast("Informe ao menos uma tag.", "error");
      resolve(chosen);
      m.close(true);
    };
    draw();
    setTimeout(() => input.focus(), 30);
  });
}

/**
 * Executa uma ação que pode exigir cancelar agendamentos (ex.: tirar a vaga de "Aprovada").
 * Se a API pedir confirmação, pergunta e repete com cancel_schedules: true.
 */
async function withScheduleConfirm(run) {
  try {
    return await run({});
  } catch (err) {
    if (!err.data?.needs_confirm) throw err;
    const ok = await confirmDialog({
      title: "Cancelar agendamentos?",
      message: err.message,
      confirm: "Cancelar agendamentos e continuar",
      danger: true,
    });
    if (!ok) return null;
    return run({ cancel_schedules: true });
  }
}

const JOB_STATUS = { review: "Para revisar", active: "Aprovada", archived: "Arquivada" };
const POST_STATUS = { active: "Ativo", archived: "Arquivado" };
const OFFER_STATUS = { active: "Ativa", archived: "Arquivada" };
const statusOptions = (kind, current, approve = true) =>
  Object.entries(kind === "post" ? POST_STATUS : kind === "offer" ? (current === "review" ? { review: "Pronta para publicar", ...OFFER_STATUS } : OFFER_STATUS) : JOB_STATUS)
    .map(([k, l]) => `<option value="${k}" ${current === k ? "selected" : ""} ${k === "active" && current !== k && !approve ? "disabled" : ""}>${l}</option>`)
    .join("");

async function setJobStatus(id, status) {
  const res = await withScheduleConfirm((extra) => api(`/jobs/${id}/status`, { method: "POST", body: { status, ...extra } }));
  if (res) toast(status === "archived" ? "Arquivado." : status === "active" ? "Liberado para publicar." : "Voltou para revisão.", "success");
  if (res) autoToast(res.auto);
  return Boolean(res);
}

/** Avisa quando a vaga entrou na fila automática do Instagram. */
function autoToast(auto) {
  if (!auto?.length) return;
  toast(`Na fila automática do Instagram: ${auto.map((a) => `@${a.account} em ${fmtDate(a.scheduled_at)}`).join(", ")}.`, "success");
}

/** Diálogo rápido para mudar só a data/hora de uma publicação agendada. */
function openReschedule(post, onDone) {
  const m = openModal(
    `<div class="modal-head"><h2>Alterar data do agendamento</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
     <div class="modal-body">
       <p style="margin:0 0 12px"><strong>${esc(post.job_title)}</strong><br><span class="small muted">Atualmente: ${esc(fmtDate(post.scheduled_at))} · ${post.targets.length} destino(s)</span></p>
       <div class="field"><label for="rs-when">Nova data e hora</label>
         <input type="datetime-local" id="rs-when" value="${toLocalInput(post.scheduled_at)}" min="${toLocalInput(new Date())}"></div>
     </div>
     <div class="modal-foot">
       <button class="btn secondary" data-close>Voltar</button>
       <button class="btn" id="rs-save">${icon("calendar")}Salvar nova data</button>
     </div>`,
    { narrow: true }
  );
  $("#rs-save", m.el).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const d = new Date($("#rs-when", m.el).value);
      if (Number.isNaN(d.getTime())) throw new Error("Escolha a data e hora.");
      await api(`/posts/${post.id}`, { method: "PUT", body: { scheduled_at: d.toISOString() } });
      m.close(true);
      toast(`Agendamento movido para ${fmtDate(d)}.`, "success");
      onDone?.();
    });
}

/** Lista de agendamentos de uma vaga com ações (alterar data, editar, enviar agora, cancelar). */
async function renderJobSchedules(box, jobId, { onChange } = {}) {
  const posts = (await api("/posts")).filter((p) => p.job_id === jobId);
  if (!box.isConnected) return posts;
  box.innerHTML = posts.length
    ? posts.map((p) => `
        <div class="sched-item">
          <div class="grow">
            <div class="sched-when">${icon("calendar")}${esc(fmtDate(p.scheduled_at))} <span class="muted">(${esc(fmtRelative(p.scheduled_at))})</span>${p.status === "sending" ? ' <span class="badge">Enviando</span>' : ""}${p.auto ? ' <span class="badge">Automática</span>' : ""}</div>
            <div class="small muted">${p.targets.map((t) => esc(t.group_name)).join(", ")}</div>
          </div>
          ${p.status === "scheduled" ? `
            <button class="btn secondary sm" ${need("envios.editar", "publicar")} data-sact="date" data-id="${p.id}">${icon("calendar")}Alterar data</button>
            <button class="btn ghost sm" ${need("envios.editar", "publicar")} data-sact="edit" data-id="${p.id}" title="Editar texto, grupos e data">${icon("edit")}</button>
            <button class="btn ghost sm" ${need("envios.editar", "publicar")} data-sact="now" data-id="${p.id}" title="Enviar agora">${icon("zap")}</button>
            <button class="btn ghost sm" ${need("envios.editar")} data-sact="cancel" data-id="${p.id}" title="Cancelar agendamento">${icon("x")}</button>` : ""}
        </div>`).join("")
    : `<div class="small muted" style="padding:6px 0">Nenhum agendamento para esta vaga.</div>`;
  const refresh = () => {
    renderJobSchedules(box, jobId, { onChange });
    onChange?.();
  };
  $$("[data-sact]", box).forEach((b) => (b.onclick = async () => {
    const post = posts.find((p) => p.id === Number(b.dataset.id));
    const act = b.dataset.sact;
    if (act === "date") return openReschedule(post, refresh);
    if (act === "edit") return openPublish({ post });
    if (act === "cancel" && !(await confirmDialog({ title: "Cancelar agendamento", message: `O envio de ${fmtDate(post.scheduled_at)} não será feito.`, confirm: "Cancelar agendamento", danger: true }))) return;
    withBusy(b, async () => {
      await api(`/posts/${post.id}/${act === "now" ? "send-now" : "cancel"}`, { method: "POST" });
      toast(act === "now" ? "Enviando agora…" : "Agendamento cancelado.", "success");
      refresh();
    });
  }));
  return posts;
}

function openJobSchedules(jobId, title) {
  const m = openModal(
    `<div class="modal-head"><h2>Agendamentos · ${esc(title)}</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
     <div class="modal-body"><div id="js-list"><div class="muted small">Carregando…</div></div></div>
     <div class="modal-foot">
       <button class="btn secondary" data-close>Fechar</button>
       <button class="btn" id="js-new" ${need("publicar")}>${icon("plus")}Novo agendamento</button>
     </div>`,
    { narrow: true, onClose: () => reloadView() }
  );
  renderJobSchedules($("#js-list", m.el), jobId).catch((err) => toast(err.message, "error"));
  $("#js-new", m.el).onclick = () => openPublish({ jobId });
}

// No celular o foco automático abre o teclado e cobre a tela
const isTouch = () => matchMedia("(hover: none) and (pointer: coarse)").matches;
const isNarrow = () => matchMedia("(max-width: 760px)").matches;
/** Abas roláveis no celular: deixa a aba atual à vista. */
const showActiveTab = (root) =>
  $$(".tabs", root).forEach((tabs) => {
    const on = $(".active", tabs);
    if (on) tabs.scrollLeft = on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2;
  });
// Teclado aberto no iPhone: as janelas usam só a parte visível, com os botões acima do teclado
if (window.visualViewport) {
  const fit = () => {
    const v = window.visualViewport;
    const hidden = v.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - v.height - v.offsetTop);
    document.documentElement.style.setProperty("--kb", `${Math.round(hidden)}px`);
  };
  window.visualViewport.addEventListener("resize", fit);
  window.visualViewport.addEventListener("scroll", fit);
}

function openModal(html, { narrow = false, className = narrow ? "sheet" : "", onClose } = {}) {
  const backdrop = document.createElement("div");
  backdrop.className = `modal-backdrop ${className}`;
  backdrop.innerHTML = `<div class="modal ${narrow ? "narrow" : ""}" role="dialog" aria-modal="true">${html}</div>`;
  $("#modal-root").appendChild(backdrop);
  document.body.style.overflow = "hidden";
  let closed = false;
  const close = (silent) => {
    if (closed) return;
    closed = true;
    backdrop.remove();
    if (!$("#modal-root").children.length) document.body.style.overflow = "";
    document.removeEventListener("keydown", onKey);
    if (!silent) onClose?.();
  };
  const onKey = (e) => e.key === "Escape" && backdrop === $("#modal-root").lastElementChild && close();
  document.addEventListener("keydown", onKey);
  backdrop.addEventListener("mousedown", (e) => e.target === backdrop && close());
  $$("[data-close]", backdrop).forEach((b) => (b.onclick = () => close()));
  return { el: backdrop, close };
}

// ------------------------------------------------------------------ estado / rotas
const state = { admin: null, settings: null };

/** O usuário tem pelo menos uma destas permissões? Só organiza a tela: quem barra é o servidor. */
const can = (...keys) => Boolean(state.admin) && keys.some((key) => state.admin.permissions.includes(key));
const contentArea = (kind, mascote) => (kind === "post" ? "posts" : kind === "offer" ? "achadinhos" : mascote ? "mascote" : "vagas");
const areaOf = (job) => contentArea(job.kind, job.source === "mascote");
const canEdit = (area) => can(`${area}.editar`) || (area === "mascote" && can("match.usar"));
/** Marca um botão ou bloco que pede permissões: <button ${need("vagas.editar", "publicar")}>. Sem uma delas, some da tela. */
const need = (...keys) => `data-need="${keys.join(" ")}"`;
const needEdit = (area) => need(area === "mascote" && can("match.usar") ? "match.usar" : `${area}.editar`);
function applyAccess() {
  const style = $("#access-css") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "access-css" }));
  style.textContent = (state.admin?.denied || []).map((key) => `[data-need~="${key}"]`).join(",") + "{display:none!important}";
}

// need: permissões que abrem a tela (basta uma)
const ROUTES = {
  match: { title: "Match", icon: "cards", need: ["match.usar"], render: renderMatch },
  painel: { title: "Painel", icon: "home", need: ["painel.ver"], add: "Nova vaga", render: renderDashboard },
  vagas: { title: "Biblioteca de vagas", icon: "library", need: ["vagas.ver"], add: "Nova vaga", render: (view) => renderLibrary(view, "job") },
  mascote: { title: "Vagas do Mascote", icon: "bot", need: ["mascote.ver"], render: (view) => renderLibrary(view, "job", { origin: "mascote" }) },
  posts: { title: "Outros posts", icon: "megaphone", need: ["posts.ver"], add: "Novo post", render: (view) => renderLibrary(view, "post") },
  modelos: { title: "Modelos de IA", icon: "sparkles", need: ["modelos.ver"], render: renderTemplates },
  achadinhos: { title: "Achadinhos", icon: "bag", need: ["achadinhos.ver"], add: "Nova oferta", render: renderOffers },
  instagram: { title: "Instagram", icon: "instagram", need: ["instagram.ver"], render: renderInstagram },
  agendamentos: { title: "Agendamentos", icon: "clock", need: ["envios.ver"], add: "Nova vaga", render: renderScheduled },
  historico: { title: "Histórico de envios", icon: "history", need: ["envios.ver"], render: renderHistory },
  grupos: { title: "Grupos do WhatsApp", icon: "groups", need: ["grupos.ver"], render: renderGroups },
  custos: { title: "Custos de IA", icon: "coins", need: ["custos.ver"], render: renderCosts },
  configuracoes: { title: "Configurações", icon: "settings", need: ["configuracoes.editar"], render: renderSettings },
  usuarios: { title: "Usuários e cargos", icon: "users", admin: true, render: renderUsers },
  conta: { title: "Notificações e conta", icon: "bell", render: renderAccount },
};
const canOpen = (route) => (ROUTES[route].admin ? Boolean(state.admin?.isAdmin) : !ROUTES[route].need || can(...ROUTES[route].need));
/** href só para telas que a pessoa pode abrir; sem ele, o link vira texto. */
const to = (route) => (canOpen(route) ? `href="#/${route}"` : "");
// Menu em grupos, na ordem do trabalho: conteúdo, envio, canais e sistema
const NAV = [
  ["", ["match", "painel"]],
  ["Conteúdo", ["vagas", "mascote", "posts", "achadinhos", "modelos"]],
  ["Envios", ["agendamentos", "historico"]],
  ["Canais", ["grupos", "instagram"]],
  ["Sistema", ["custos", "configuracoes", "usuarios", "conta"]],
];
// As vagas do Mascote contam no Match; sem acesso a ele, na lista delas
const navBadge = (route) =>
  route === "vagas" ? ["review-badge", "Vagas aguardando revisão"]
  : route === (can("match.usar") ? "match" : "mascote") ? ["mascote-badge", "Vagas do Mascote aguardando revisão"] : [];

/** Página inicial: o Match ou, para quem não o usa, a primeira tela do menu que a pessoa pode abrir. */
const homeRoute = () => NAV.flatMap(([, keys]) => keys).find(canOpen);
function currentRoute() {
  const key = location.hash.replace(/^#\/?/, "").split("?")[0];
  const route = key === "administradores" ? "usuarios" : key; // endereço antigo
  return Object.hasOwn(ROUTES, route) && canOpen(route) ? route : homeRoute();
}

window.addEventListener("hashchange", () => {
  document.body.classList.remove("nav-lock");
  $("#modal-root").innerHTML = "";
  document.body.style.overflow = "";
  if (state.admin) renderShell();
});

async function boot() {
  try {
    const s = await api("/auth/state");
    state.admin = s.admin;
    if (s.needsSetup) return renderAuth(true);
    if (!s.admin) return renderAuth();
    applyAccess();
    renderShell();
    syncPush(api).catch(() => {});
  } catch (err) {
    $("#app").innerHTML = `<div class="boot">Não foi possível carregar: ${esc(err.message)}</div>`;
  }
}

// ------------------------------------------------------------------ login / setup
function renderAuth(setup = false) {
  $("#modal-root").innerHTML = "";
  document.body.style.overflow = "";
  document.title = "Entrar · Central TEDSP";
  $("#app").innerHTML = `
    <div class="auth"><div class="card">
      <div class="logo">${LOGO}</div>
      <h2>${setup ? "Bem-vindo! Crie o primeiro administrador" : "Entrar no painel"}</h2>
      <p>${setup ? "Este será o acesso principal. Depois você poderá cadastrar a equipe, com um cargo para cada pessoa." : "Use o e-mail e a senha do seu acesso."}</p>
      <form id="auth-form">
        ${setup ? `<div class="field"><label for="name">Nome</label><input id="name" name="name" type="text" required autocomplete="name"></div>` : ""}
        <div class="field"><label for="email">E-mail</label><input id="email" name="email" type="email" required autocomplete="username"></div>
        <div class="field"><label for="password">Senha</label><input id="password" name="password" type="password" required minlength="${setup ? 8 : 1}" autocomplete="${setup ? "new-password" : "current-password"}">
          ${setup ? '<span class="hint">Mínimo de 8 caracteres.</span>' : ""}</div>
        <button class="btn block" type="submit">${setup ? "Criar acesso e entrar" : "Entrar"}</button>
      </form>
    </div></div>`;
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    await withBusy(e.submitter, async () => {
      await api(setup ? "/auth/setup" : "/auth/login", { method: "POST", body });
      await boot();
    });
  };
}

// ------------------------------------------------------------------ casca
function renderShell() {
  const route = currentRoute();
  const { title } = ROUTES[route];
  const adds = { posts: "posts", achadinhos: "achadinhos" }[route] || "vagas"; // o que o botão do topo cria
  const add = canEdit(adds) && ROUTES[route].add;
  document.title = `${title} · Central TEDSP`;
  $("#app").innerHTML = `
    <div class="shell route-${route}">
      <aside class="sidebar">
        <a class="logo" href="#/${homeRoute()}">${LOGO}</a>
        <nav class="nav">
          ${NAV.map(([group, keys]) => [group, keys.filter(canOpen)]).filter(([, keys]) => keys.length).map(([group, keys]) => `${group ? `<div class="nav-group">${group}</div>` : ""}${keys.map((k) => {
            const active = k === route;
            const [badgeId, badgeTitle] = navBadge(k);
            return `<a href="#/${k}" ${active ? 'class="active" aria-current="page"' : ""}>${icon(ROUTES[k].icon)}<span>${esc(ROUTES[k].title)}</span>${badgeId ? `<span class="nav-badge hidden" id="${badgeId}" title="${badgeTitle}"></span>` : ""}</a>`;
          }).join("")}`).join("")}
        </nav>
        <div class="sidebar-foot">
          <a class="me" href="#/conta" title="Notificações e conta">
            <div class="who">${esc(state.admin.name)}</div>
            <div class="email">${esc(state.admin.role?.name || "Sem cargo")}${state.admin.custom ? " · acesso próprio" : ""}</div>
          </a>
          <button class="icon-btn" id="logout" title="Sair" aria-label="Sair">${icon("logout")}</button>
        </div>
      </aside>
      <div class="nav-scrim" id="nav-scrim"></div>
      <main class="main">
        <header class="topbar">
          <div class="row" style="gap:8px">
            <button class="icon-btn menu-btn" id="menu-btn" aria-label="Menu" aria-expanded="false">${icon("menu")}</button>
            <h1>${esc(title)}</h1>
          </div>
          <div class="row">
            <a class="status-pill" id="wa-status" ${to("configuracoes")}><span class="dot"></span><span class="pill-text">WhatsApp…</span></a>
            ${add ? `<button class="btn" id="new-job" aria-label="${add}">${icon("plus")}<span>${add}</span></button>` : ""}
          </div>
        </header>
        <div class="content" id="view"></div>
      </main>
    </div>`;
  $("#logout").onclick = async () => {
    await disablePush(api).catch(() => {}); // sem login, este aparelho não deve continuar mostrando as vagas
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    state.admin = null;
    renderAuth();
  };
  const setNav = (open) => {
    $(".shell").classList.toggle("nav-open", open);
    $("#menu-btn").setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("nav-lock", open);
  };
  $("#menu-btn").onclick = () => setNav(!$(".shell").classList.contains("nav-open"));
  $("#nav-scrim").onclick = () => setNav(false);
  $(".sidebar").addEventListener("click", (e) => e.target.closest("a") && setNav(false));
  if (add) $("#new-job").onclick = () => (adds === "achadinhos" ? openOfferAdd() : openJobEditor(null, { kind: adds === "posts" ? "post" : "job" }));
  refreshStatus();
  refreshReviewBadge();
  Promise.resolve(ROUTES[route].render($("#view"))).catch((err) => {
    $("#view").innerHTML = `<div class="card empty"><h3>Não foi possível carregar</h3><p>${esc(err.message)}</p></div>`;
  });
}

async function refreshStatus() {
  const pill = $("#wa-status");
  if (!pill) return;
  try {
    const s = await api("/evolution/status");
    pill.className = `status-pill ${s.ok ? "ok" : "bad"}`;
    const label = s.ok ? "WhatsApp conectado" : s.state === "erro" ? "Evolution não configurada" : `WhatsApp: ${s.state}`;
    pill.innerHTML = `<span class="dot"></span><span class="pill-text">${esc(label)}</span>`;
    pill.title = s.error ? `${label}: ${s.error}` : label;
    pill.setAttribute("aria-label", label);
  } catch {
    /* ignorado */
  }
}

async function refreshReviewBadge(origin = "") {
  const setBadge = (id, n) => {
    const badge = $(id);
    if (!badge) return;
    badge.textContent = n;
    badge.classList.toggle("hidden", !n);
  };
  try {
    const none = { review: 0, active: 0, archived: 0 };
    const [counts, mascote] = await Promise.all([
      can("vagas.ver") ? api("/jobs/counts") : none,
      can("mascote.ver", "match.usar") ? api("/jobs/counts?origin=mascote") : none,
    ]);
    setBadge("#review-badge", counts.review);
    setBadge("#mascote-badge", mascote.review);
    // Número no ícone do sistema instalado (iPhone, Android e computador)
    if (mascote.review) navigator.setAppBadge?.(mascote.review).catch(() => {});
    else navigator.clearAppBadge?.().catch(() => {});
    return origin === "mascote" ? mascote : counts;
  } catch {
    return null;
  }
}

async function loadSettings(force = false) {
  if (!state.settings || force) state.settings = await api("/settings");
  return state.settings;
}

// ------------------------------------------------------------------ painel
async function renderDashboard(view) {
  view.innerHTML = `<div class="muted">Carregando…</div>`;
  const [stats, posts, jobs] = await Promise.all([api("/dashboard"), can("envios.ver") ? api("/posts") : [], can("vagas.ver") ? api("/jobs") : []]);
  // O que espera uma ação sua vem primeiro; o botão cheio fica só no primeiro item
  const todo = [
    !stats.groups && can("grupos.editar") && { tone: "warn", icon: "groups", title: "Nenhum grupo ativo", text: "Ative os grupos onde as vagas serão publicadas.", href: "#/grupos", cta: "Escolher grupos" },
    stats.failedWeek && can("envios.ver") && { tone: "danger", icon: "alert", title: `${plural(stats.failedWeek, "publicação", "publicações")} com falha`, text: "Nos últimos 7 dias.", href: "#/historico", cta: "Ver histórico" },
    stats.mascoteReview && can("match.usar") && { icon: "cards", title: `${plural(stats.mascoteReview, "vaga", "vagas")} do Mascote para revisar`, text: "No Match, arraste para arquivar ou publicar.", href: "#/match", cta: "Abrir o Match", main: true },
    stats.review && canEdit("vagas") && { icon: "instagram", title: `${plural(stats.review, "vaga", "vagas")} do Instagram para revisar`, text: "Revise e aprove antes de publicar.", href: "#/vagas", cta: "Revisar", review: true, main: true },
  ].filter(Boolean);
  const mainTodo = todo.find((t) => t.main);
  view.innerHTML = `
    ${todo.length ? `<section class="card todo" aria-label="Pendências">${todo.map((t) => `
      <div class="todo-item ${t.tone || ""}">${icon(t.icon)}<div><strong>${esc(t.title)}</strong><div class="small">${esc(t.text)}</div></div><a class="btn sm ${t === mainTodo ? "" : "secondary"}" href="${t.href}" ${t.review ? "data-tab-review" : ""}>${t.cta}</a></div>`).join("")}</section>` : ""}
    <div class="card stats strip">
      <a class="stat" ${to("vagas")}><div class="num">${stats.jobs}</div><div class="lbl">Vagas ativas</div></a>
      <a class="stat" ${to("agendamentos")}><div class="num">${stats.scheduled}</div><div class="lbl">Agendadas</div></a>
      <a class="stat" ${to("historico")}><div class="num">${stats.sentWeek}</div><div class="lbl">Enviadas em 7 dias</div></a>
      <a class="stat" ${to("grupos")}><div class="num">${stats.groups}</div><div class="lbl">Grupos ativos</div></a>
    </div>
    <div class="stats-more">
      <a ${to("instagram")}><strong>${stats.igSentWeek}</strong> no Instagram em 7 dias, em ${plural(stats.igAccounts, "conta", "contas")}</a>
      <a ${to("posts")}><strong>${stats.posts}</strong> outros posts ativos</a>
      ${stats.aiCostMonth === null ? "" : `<a href="#/custos"><strong>${fmtUsd(stats.aiCostMonth)}</strong> de IA neste mês</a>`}
    </div>
    <section class="card card-pad evo" id="evo" aria-label="Evolução no Instagram"><div class="muted">Carregando a evolução do Instagram…</div></section>
    <div class="grid-2" style="align-items:start;gap:20px">
      <section class="card card-pad" ${need("envios.ver")}>
        <div class="section-title"><h2>Próximas publicações</h2><a href="#/agendamentos" class="small">Ver todas</a></div>
        ${posts.length ? `<div class="list">${posts.slice(0, 6).map((p) => `
            <div class="list-item dash-item">
              <div class="grow"><div class="title">${esc(p.job_title)}</div>
              <div class="small muted">${fmtDate(p.scheduled_at)} · ${plural(p.targets.length, "destino", "destinos")}${p.targets.some((t) => t.channel === "instagram") ? " · Instagram" : ""}</div></div>
              ${p.status === "sending" ? '<span class="badge brand">Enviando</span>' : `<span class="small muted">${esc(fmtRelative(p.scheduled_at))}</span>`}
            </div>`).join("")}</div>`
          : `<div class="empty" style="padding:24px">Nenhuma publicação agendada.</div>`}
      </section>
      <section class="card card-pad" ${need("vagas.ver")}>
        <div class="section-title"><h2>Vagas recentes</h2><a href="#/vagas" class="small">Abrir biblioteca</a></div>
        ${jobs.length ? `<div class="list">${jobs.slice(0, 6).map((j) => `
            <div class="list-item dash-item">
              <div class="post-thumb" style="width:44px;height:44px">${j.image ? `<img src="${imgUrl(j.image)}" alt="">` : icon("library")}</div>
              <div class="grow"><div class="title">${esc(j.title)}</div><div class="small muted">${esc([j.company, j.location].filter(Boolean).join(" · ") || "—")}</div></div>
              <button class="btn secondary sm" ${need("publicar")} data-publish="${j.id}">Publicar</button>
            </div>`).join("")}</div>`
          : `<div class="empty" style="padding:24px">A biblioteca está vazia. Clique em <strong>Nova vaga</strong> para começar.</div>`}
      </section>
    </div>`;
  $$("[data-publish]", view).forEach((b) => (b.onclick = () => openPublish({ jobId: Number(b.dataset.publish) })));
  $("[data-tab-review]", view)?.addEventListener("click", () => (libraryState.tab = "review"));
  renderEvolution($("#evo", view));
}

// ------------------------------------------------------------------ painel: evolução no Instagram
const EVO_METRICS = {
  followers: { label: "Seguidores", hint: "Total hoje", note: "Ganho de seguidores de cada página desde o início do período." },
  reach: { label: "Alcance por dia", hint: "Média diária", note: "Contas que viram algum conteúdo, por dia." },
  views: { label: "Visualizações", hint: "Soma do período", note: "Vezes que o conteúdo foi exibido, por dia." },
  interactions: { label: "Interações", hint: "Soma do período", note: "Curtidas, comentários, compartilhamentos e salvamentos, por dia." },
};
// Ordem fixa e conferida para daltonismo; a cor é da página e não muda com o filtro
const EVO_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const evoState = { days: 30, metric: "followers", account: "" };
const fmtDay = (day, opts = { day: "2-digit", month: "2-digit" }) => new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", opts);
const fmtSigned = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtInt(Math.abs(n))}`;

function evoDays(today, count, last) {
  const base = Date.parse(`${today}T12:00:00Z`);
  return Array.from({ length: count }, (_, i) => new Date(base - (last + count - 1 - i) * 86400_000).toISOString().slice(0, 10));
}

/** Resumo de uma página em uma métrica: valor do período e variação. */
function evoSummary(account, key, { today, days }) {
  const byDay = new Map(account.rows.map((r) => [r.day, r[key]]));
  const read = (list) => list.map((d) => byDay.get(d) ?? null);
  if (key === "followers") {
    const list = evoDays(today, days + 1, 0);
    const values = read(list);
    const first = values.findIndex((v) => v !== null);
    const last = values.findLastIndex((v) => v !== null);
    return {
      days: list, values, since: first >= 0 ? list[first] : null,
      value: account.followers ?? values[last] ?? null,
      delta: first >= 0 && last > first ? values[last] - values[first] : null,
    };
  }
  const list = evoDays(today, days, 1);
  const values = read(list);
  const known = values.filter((v) => v !== null);
  const before = read(evoDays(today, days, days + 1)).filter((v) => v !== null);
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const enough = days * 0.8; // com poucos dias, a comparação enganaria
  return {
    days: list, values,
    value: !known.length ? null : key === "reach" ? mean(known) : known.reduce((s, v) => s + v, 0),
    mean: known.length >= enough && before.length >= enough ? mean(known) : null,
    before: known.length >= enough && before.length >= enough ? mean(before) : null,
  };
}

/** Soma das páginas. A variação só usa as que têm dados dos dois períodos. */
function evoTotal(list, key) {
  const have = list.filter((s) => s.value !== null);
  const value = have.length ? have.reduce((n, s) => n + s.value, 0) : null;
  if (key === "followers") {
    const moved = list.filter((s) => s.delta !== null);
    return { value, delta: moved.length ? moved.reduce((n, s) => n + s.delta, 0) : null };
  }
  const pairs = list.filter((s) => s.before !== null);
  const before = pairs.reduce((n, s) => n + s.before, 0);
  return { value, change: before > 0 ? pairs.reduce((n, s) => n + s.mean, 0) / before - 1 : null };
}
const evoValue = (v) => (v === null ? "—" : fmtInt(Math.round(v)));
function evoDelta(total) {
  const n = total.delta ?? total.change ?? null;
  if (n === null) return "";
  const text = total.delta !== undefined ? fmtSigned(n) : `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtPct(Math.abs(n))}`;
  return `<span class="evo-delta ${n > 0 ? "up" : n < 0 ? "down" : ""}">${text}</span>`;
}

function evoTicks(min, max) {
  const raw = Math.max((max - min) / 4, 1);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw);
  const ticks = [];
  for (let v = Math.floor(min / step) * step; ; v += step) {
    ticks.push(v);
    if (v >= max && ticks.length > 1) return ticks;
  }
}

/** Gráfico de linhas com leitura por dia (mouse, toque ou setas do teclado). bridge: liga os pontos por cima dos dias sem dados. */
function evoChart(el, { days, series, signed, zero, bridge, label }) {
  const W = Math.max(el.clientWidth, 240);
  const H = W < 520 ? 210 : 260;
  const all = series.flatMap((s) => s.values).filter((v) => v !== null);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const ticks = evoTicks(zero ? Math.min(0, min) : min, zero ? Math.max(0, max) : max);
  const fmt = signed ? fmtSigned : fmtInt;
  const left = Math.max(...ticks.map((t) => fmt(t).length)) * 7 + 12;
  const box = { x0: left, x1: W - 10, y0: 10, y1: H - 26 };
  const x = (i) => box.x0 + (days.length > 1 ? i / (days.length - 1) : 0.5) * (box.x1 - box.x0);
  const y = (v) => box.y1 - ((v - ticks[0]) / (ticks.at(-1) - ticks[0])) * (box.y1 - box.y0);
  const every = Math.ceil(days.length / Math.max(2, Math.floor((box.x1 - box.x0) / 64)));
  const lines = series.map((s) => {
    let path = "";
    let dots = "";
    s.values.forEach((v, i) => {
      if (v === null) return;
      const known = (list) => (bridge ? list.some((n) => n !== null) : (list.at(-1) ?? null) !== null);
      const start = !known(s.values.slice(0, i));
      const end = !known(s.values.slice(i + 1).reverse());
      if (start && end) dots += `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${s.color}"/>`;
      path += `${start ? "M" : "L"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    });
    return `<path d="${path}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
  });
  el.innerHTML = `
    <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
      ${ticks.map((t) => `<line x1="${box.x0}" x2="${box.x1}" y1="${y(t)}" y2="${y(t)}" class="evo-grid ${t === 0 ? "base" : ""}"/><text x="${box.x0 - 8}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join("")}
      ${days.map((d, i) => ((days.length - 1 - i) % every ? "" : `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === days.length - 1 && days.length > 1 ? "end" : i === 0 ? "start" : "middle"}">${fmtDay(d)}</text>`)).join("")}
      ${lines.join("")}
      <g class="evo-cursor" hidden><line y1="${box.y0}" y2="${box.y1}"/>${series.map((s) => `<circle r="4.5" fill="${s.color}"/>`).join("")}</g>
    </svg><div class="evo-tip" hidden></div>`;
  const cursor = $(".evo-cursor", el);
  const tip = $(".evo-tip", el);
  let at = null;
  const hide = () => {
    at = null;
    cursor.setAttribute("hidden", "");
    tip.hidden = true;
  };
  function show(i) {
    at = Math.min(days.length - 1, Math.max(0, i));
    cursor.removeAttribute("hidden");
    $("line", cursor).setAttribute("x1", x(at));
    $("line", cursor).setAttribute("x2", x(at));
    $$("circle", cursor).forEach((c, n) => {
      const v = series[n].values[at];
      c.style.display = v === null ? "none" : "";
      if (v !== null) {
        c.setAttribute("cx", x(at));
        c.setAttribute("cy", y(v));
      }
    });
    tip.hidden = false;
    tip.innerHTML = `<div class="small muted">${fmtDay(days[at], { weekday: "short", day: "2-digit", month: "2-digit" })}</div>${series
      .map((s) => `<div class="evo-tip-row"><i style="background:${s.color}"></i><strong>${s.values[at] === null ? "sem dados" : fmt(s.values[at])}</strong><span>${esc(s.name)}${s.totals?.[at] != null ? ` · ${fmtInt(s.totals[at])}` : ""}</span></div>`).join("")}`;
    const w = tip.offsetWidth;
    tip.style.left = `${Math.max(0, Math.min(W - w, x(at) + (x(at) + w + 14 > W ? -w - 12 : 12)))}px`;
  }
  el.onpointermove = el.onpointerdown = (e) => {
    const px = e.clientX - el.getBoundingClientRect().left;
    show(Math.round(((px - box.x0) / (box.x1 - box.x0)) * (days.length - 1)));
  };
  el.onpointerleave = (e) => e.pointerType === "mouse" && hide();
  el.onblur = hide;
  el.onfocus = () => el.matches(":focus-visible") && show(days.length - 1);
  el.onkeydown = (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    show((at ?? days.length - 1) + move);
  };
}

async function renderEvolution(el) {
  const load = () => api(`/instagram/metrics?days=${evoState.days}`);
  let data;
  try {
    data = await load();
  } catch (err) {
    el.innerHTML = `<div class="notice warn">Não foi possível carregar a evolução do Instagram: ${esc(err.message)}</div>`;
    return;
  }
  if (!el.isConnected) return;
  if (!data.accounts.length) {
    if (!data.configured) return el.remove();
    el.innerHTML = `<div class="section-title"><h2>Evolução no Instagram</h2></div><p class="muted" style="margin:0">Nenhuma página conectada. <a href="#/instagram">Conectar contas</a></p>`;
    return;
  }

  function draw() {
    const { accounts, today, days } = data;
    if (evoState.account && !accounts.some((a) => a.id === evoState.account)) evoState.account = "";
    const color = (a) => EVO_COLORS[accounts.indexOf(a)] || "#a8a29e";
    const shown = accounts.filter((a) => !evoState.account || a.id === evoState.account);
    const key = evoState.metric;
    const metric = EVO_METRICS[key];
    const sums = Object.fromEntries(Object.keys(EVO_METRICS).map((k) => [k, new Map(accounts.map((a) => [a, evoSummary(a, k, { today, days })]))]));
    const current = sums[key];
    const one = shown.length === 1;
    const gain = key === "followers" && !one;
    // O ganho de seguidores precisa de dois dias para existir
    const plotted = shown.filter((a) => current.get(a).values.filter((v) => v !== null).length > (gain ? 1 : 0)).slice(0, EVO_COLORS.length);
    const series = plotted.map((a) => {
      const s = current.get(a);
      const first = s.values.find((v) => v !== null);
      return {
        name: `@${a.username}`, color: color(a),
        values: gain ? s.values.map((v) => (v === null ? null : v - first)) : s.values,
        totals: gain ? s.values : null,
      };
    });
    const list = current.get(accounts[0]).days;
    const errors = accounts.filter((a) => a.error);
    const progress = Math.min(...accounts.map((a) => a.progress));
    const checked = accounts.map((a) => a.checked_at).filter(Boolean).sort().at(-1);
    const total = (k) => evoTotal(shown.map((a) => sums[k].get(a)), k);
    const since = key === "followers" ? plotted.map((a) => current.get(a).since).sort()[0] : null;
    const compared = key !== "followers" && shown.some((a) => current.get(a).before !== null);

    el.innerHTML = `
      <div class="section-title"><h2>Evolução no Instagram</h2>
        <div class="tabs" role="group" aria-label="Período">${[7, 30, 90].map((d) => `<button type="button" data-days="${d}" aria-pressed="${d === days}" class="${d === days ? "active" : ""}">${d} dias</button>`).join("")}</div></div>
      ${errors.length ? `<div class="notice warn"><strong>A Meta recusou a busca de ${errors.map((a) => `@${esc(a.username)}`).join(", ")}.</strong> ${esc(errors[0].error)} <a href="#/instagram">Abrir Instagram</a></div>`
        : progress < 0.95 ? `<div class="notice">Buscando o histórico na Meta (${Math.round(progress * 100)}%). Os dias aparecem aos poucos, do mais recente para o mais antigo.</div>` : ""}
      <div class="evo-tiles" role="group" aria-label="Métrica">${Object.entries(EVO_METRICS).map(([k, m]) => {
        const t = total(k);
        return `<button type="button" data-metric="${k}" aria-pressed="${k === key}"><span class="lbl">${m.label}</span><span class="evo-num"><strong>${evoValue(t.value)}</strong>${evoDelta(t)}</span><span class="small muted">${m.hint}</span></button>`;
      }).join("")}</div>
      <div class="evo-body ${accounts.length > 1 ? "" : "single"}">
        <div class="evo-main">
          <p class="small muted">${key === "followers" && one ? `Total de seguidores de @${esc(shown[0].username)}, por dia.` : metric.note}${key === "reach" && !one ? " Quem vê duas páginas conta duas vezes no total." : ""}${since > list[0] ? ` Dados desde ${fmtDay(since)}.` : ""}</p>
          ${series.length ? `<div class="evo-chart" tabindex="0" aria-label="${esc(metric.label)} por dia. Use as setas para ler cada dia."></div>`
            : `<div class="empty" style="padding:40px 16px">${errors.length ? "Sem dados para mostrar." : "Ainda não há dados suficientes deste período."}</div>`}
        </div>
        ${accounts.length > 1 ? `<div class="evo-pages" role="group" aria-label="Páginas">
          <button type="button" data-account="" aria-pressed="${!evoState.account}"><i class="all"></i><span class="evo-name">Todas as páginas</span></button>
          ${accounts.map((a) => `<button type="button" data-account="${esc(a.id)}" aria-pressed="${a.id === evoState.account}"><i style="background:${color(a)}"></i><span class="evo-name">@${esc(a.username)}</span><span class="evo-num"><strong>${evoValue(current.get(a).value)}</strong>${evoDelta(evoTotal([current.get(a)], key)) || '<span class="evo-delta">—</span>'}</span></button>`).join("")}
        </div>` : ""}
      </div>
      ${series.length ? `<details class="evo-table"><summary>Ver os números por dia</summary><div class="table-scroll"><table class="table"><thead><tr><th>Dia</th>${plotted.map((a) => `<th>@${esc(a.username)}</th>`).join("")}</tr></thead>
        <tbody>${list.map((d, i) => `<tr><td>${fmtDay(d)}</td>${plotted.map((a) => `<td>${evoValue(current.get(a).values[i])}</td>`).join("")}</tr>`).reverse().join("")}</tbody></table></div></details>` : ""}
      <p class="small muted evo-foot">${compared ? `Variação em relação aos ${days} dias anteriores. ` : ""}Os números da Meta podem levar até 48 horas para fechar.${checked ? ` Atualizado ${esc(fmtRelative(checked))}.` : ""}</p>`;

    const chart = $(".evo-chart", el);
    if (chart) {
      const options = { days: list, series, signed: gain, zero: gain || key !== "followers", bridge: key === "followers", label: `${metric.label}, de ${fmtDay(list[0])} a ${fmtDay(list.at(-1))}` };
      let width = chart.clientWidth;
      evoChart(chart, options);
      const observer = new ResizeObserver(() => {
        if (!chart.isConnected) return observer.disconnect();
        if (chart.clientWidth === width) return;
        width = chart.clientWidth;
        evoChart(chart, options);
      });
      observer.observe(chart);
    }
    // Redesenha e devolve o foco ao botão usado
    const pick = (attr, apply) => $$(`[data-${attr}]`, el).forEach((b) => (b.onclick = async () => {
      await apply(b.dataset[attr]);
      if (!el.isConnected) return;
      const open = $(".evo-table", el)?.open;
      draw();
      if (open && $(".evo-table", el)) $(".evo-table", el).open = true;
      $(`[data-${attr}="${CSS.escape(b.dataset[attr])}"]`, el)?.focus({ preventScroll: true });
    }));
    pick("metric", (v) => (evoState.metric = v));
    pick("account", (v) => (evoState.account = v === evoState.account ? "" : v));
    pick("days", async (v) => {
      evoState.days = Number(v);
      el.classList.add("evo-loading");
      try {
        const fresh = await load();
        if (fresh.days === evoState.days) data = fresh;
      } catch (err) {
        evoState.days = data.days;
        toast(err.message, "error");
      }
      el.classList.remove("evo-loading");
    });
  }
  draw();
}

// ------------------------------------------------------------------ biblioteca
const savedSort = (() => { try { return localStorage.getItem("cvc_sort") || "updated"; } catch { return "updated"; } })();
// Estado separado para a biblioteca de vagas e para a de outros posts
const libraryStates = { job: { tab: null, q: "", sort: savedSort, tag: "" }, mascote: { tab: null, q: "", sort: savedSort, tag: "" }, post: { tab: null, q: "", sort: savedSort }, offer: { tab: null, q: "", sort: savedSort } };
const libraryState = libraryStates.job;
const SORT_OPTIONS = [
  ["updated", "Última atualização"],
  ["schedule", "Próximo agendamento"],
  ["sent", "Último envio"],
  ["created", "Mais recentes (cadastro)"],
];

async function renderLibrary(view, kind = "job", { origin = "" } = {}) {
  const isMascote = origin === "mascote"; // Vagas do Mascote: mesma biblioteca, só as vagas captadas pelo n8n
  const isPost = kind !== "job"; // posts e ofertas: sem revisão, sem empresa/local
  const isOffer = kind === "offer";
  const libraryState = libraryStates[origin || kind];
  const area = contentArea(kind, isMascote);
  const counts = isPost
    ? await api(`/jobs/counts?kind=${kind}`).catch(() => ({ review: 0, active: 0, archived: 0 }))
    : (await refreshReviewBadge(origin)) || { review: 0, active: 0, archived: 0 };
  if (isPost) refreshReviewBadge();
  if (!libraryState.tab || (isPost && libraryState.tab === "review")) libraryState.tab = !isPost && counts.review ? "review" : "active";
  const tab = (key, label) =>
    `<button data-tab="${key}" class="${libraryState.tab === key ? "active" : ""}">${label}${counts[key] ? ` <span class="tab-count ${key === "review" ? "warn" : ""}">${counts[key]}</span>` : ""}</button>`;
  view.innerHTML = `
    <div class="toolbar">
      <div class="tabs">
        ${isPost ? "" : tab("review", "Para revisar")}
        ${tab("active", isPost && !isOffer ? "Ativos" : "Ativas")}
        ${tab("archived", isPost && !isOffer ? "Arquivados" : "Arquivadas")}
      </div>
      <input type="search" id="q" placeholder="${isOffer ? "Buscar por produto ou texto…" : isPost ? "Buscar por título ou texto…" : "Buscar por cargo, empresa, cidade…"}" value="${esc(libraryState.q)}">
      <label class="sort-label"><span>Ordenar por</span>
        <select id="sort">${SORT_OPTIONS.map(([v, l]) => `<option value="${v}" ${libraryState.sort === v ? "selected" : ""}>${l}</option>`).join("")}</select>
      </label>
      ${isMascote ? `<button class="btn secondary sm tool-btn" ${need("configuracoes.editar")} id="mascote-conn" aria-label="Conexão com o n8n" title="Conexão com o n8n">${icon("link")}<span>Conexão com o n8n</span></button>` : ""}
    </div>
    ${isMascote ? `${counts.review ? `<a class="match-cta" ${need("match.usar")} href="#/match"><span class="match-cta-ico">${icon("cards")}</span><span class="grow"><strong>Match</strong><span>${plural(counts.review, "vaga", "vagas")} para revisar, uma por vez. Arraste para arquivar ou publicar.</span></span><span class="match-cta-go">Começar</span></a>` : ""}
      <p class="muted small mascote-intro">Vagas que o Mascote (n8n) captou no Facebook e em outras fontes. Cada uma chega com a tag da cidade e o texto já escrito pela IA.</p>
      <div class="card ai-missing" id="ai-missing" hidden></div>` : ""}
    ${isPost && !isOffer ? `<p class="muted small" style="margin:-6px 0 16px">Avisos, dicas, divulgações e tudo o que não é vaga. Publique nos grupos do WhatsApp e no Instagram, na hora ou agendado.</p>` : ""}
    ${kind === "job" ? `<div class="tag-filter lib" id="lib-tags" hidden></div>` : ""}
    <div id="jobs"><div class="muted">Carregando…</div></div>`;
  showActiveTab(view);
  $("#mascote-conn", view)?.addEventListener("click", () => openMascoteConnection());
  $("#sort", view).onchange = (e) => {
    libraryState.sort = e.target.value;
    try { localStorage.setItem("cvc_sort", libraryState.sort); } catch { /* ignorado */ }
    loadJobs();
  };
  $$("[data-tab]", view).forEach(
    (b) => (b.onclick = () => {
      libraryState.tab = b.dataset.tab;
      renderLibrary(view, kind, { origin });
    })
  );
  let t;
  $("#q", view).oninput = (e) => {
    clearTimeout(t);
    t = setTimeout(() => {
      libraryState.q = e.target.value;
      loadJobs();
    }, 250);
  };

  // Vagas em revisão que ainda estão com o texto original (chegaram antes do texto automático ou a IA falhou)
  let textTimer;
  async function loadMissingTexts() {
    const box = $("#ai-missing", view);
    if (!box) return;
    const { missing, pending } = await api("/mascote/texts");
    box.hidden = libraryState.tab !== "review" || (!missing && !pending);
    clearTimeout(textTimer);
    if (box.hidden) return;
    // Com filtro ou busca, a vaga pendente pode não estar na lista: o aviso se atualiza por conta própria
    if (pending) textTimer = setTimeout(() => box.isConnected && loadMissingTexts().catch(() => {}), 5000);
    const jobs = (n) => plural(n, "vaga", "vagas");
    box.innerHTML = `${icon("sparkles")}<span>${pending ? `A IA está escrevendo o texto de <strong>${jobs(pending)}</strong>.` : ""} ${missing ? `<strong>${jobs(missing)}</strong> ainda com o texto original.` : ""}</span>
      ${missing ? `<button type="button" class="btn ai sm" ${need("ia", ...(can("match.usar") ? [] : ["mascote.editar"]))}>Gerar textos</button>` : ""}`;
    $("button", box)?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      if (!(await confirmDialog({ title: "Gerar textos com IA", message: `A IA vai escrever o texto de ${jobs(missing)} com o seu modelo padrão. Cada vaga é uma chamada paga à IA, registrada em Custos de IA.`, confirm: "Gerar textos" }))) return;
      withBusy(btn, async () => {
        await api("/mascote/texts", { method: "POST" });
        view._reload();
      });
    });
  }

  // Filtro por tag do perfil de origem (só vagas). As contagens seguem a aba atual.
  async function loadTagFilter() {
    const bar = $("#lib-tags", view);
    if (!bar) return;
    const { tags, untagged } = await api(`/jobs/tag-counts?${new URLSearchParams({ status: libraryState.tab, kind, origin })}`);
    if (!tags.length) {
      libraryState.tag = "";
      bar.hidden = true;
      return;
    }
    if (libraryState.tag && libraryState.tag !== "none" && !tags.some((t) => String(t.id) === libraryState.tag)) libraryState.tag = "";
    const chip = (value, label, n) =>
      `<button type="button" class="tag-chip pick ${libraryState.tag === value ? "on" : ""}" data-ltag="${value}">${label}${n != null ? ` <b>${n}</b>` : ""}</button>`;
    bar.innerHTML = `<span class="small muted">${icon("tag").replace("<svg", '<svg width="13" height="13" style="vertical-align:-2px"')} Tags:</span>
      ${chip("", "Todas", null)}
      ${tags.map((t) => chip(String(t.id), esc(t.name), t.n)).join("")}
      ${chip("none", "Sem tag", untagged)}
      ${isMascote ? "" : `<a class="link-btn small" ${need("instagram.ver")} href="#/instagram" style="margin-left:4px">Gerenciar tags dos perfis</a>`}`;
    bar.hidden = false;
    $$("[data-ltag]", bar).forEach((b) => (b.onclick = () => {
      libraryState.tag = b.dataset.ltag;
      $$("[data-ltag]", bar).forEach((x) => x.classList.toggle("on", x === b));
      loadJobs();
    }));
  }

  let pollTimer;
  async function loadJobs() {
    const params = new URLSearchParams({ status: libraryState.tab, q: libraryState.q, sort: libraryState.sort, kind, origin });
    if (kind === "job" && libraryState.tag) params.set("tag", libraryState.tag);
    const jobs = await api(`/jobs?${params}`);
    const box = $("#jobs", view);
    if (!box) return;
    if (!jobs.length && libraryState.tag) {
      box.innerHTML = `<div class="card empty">${icon("tag")}<h3>Nenhuma vaga com esta tag</h3>
        <p>Nesta aba não há vagas com a tag escolhida${libraryState.q ? " que combinem com a busca" : ""}.</p>
        <button class="btn secondary" id="clear-tag">Ver todas as vagas</button></div>`;
      $("#clear-tag", box).onclick = () => {
        libraryState.tag = "";
        $$("[data-ltag]", view).forEach((x) => x.classList.toggle("on", x.dataset.ltag === ""));
        loadJobs();
      };
      return;
    }
    if (!jobs.length && isMascote) {
      const review = libraryState.tab === "review";
      box.innerHTML = `<div class="card empty">${icon(review ? "checkCircle" : "bot")}<h3>${libraryState.q ? "Nenhuma vaga encontrada" : review ? "Nada para revisar" : libraryState.tab === "archived" ? "Nenhuma vaga arquivada" : "Nenhuma vaga aprovada ainda"}</h3>
        <p>${review ? "Quando o Mascote captar vagas, elas aparecem aqui para você revisar antes de publicar." : "Aprove as vagas da aba Para revisar para publicá-las."}</p>
        ${review ? `<button class="btn secondary" id="empty-conn" ${need("configuracoes.editar")}>${icon("link")}Conexão com o n8n</button>` : ""}</div>`;
      $("#empty-conn", box)?.addEventListener("click", () => openMascoteConnection());
      return;
    }
    if (!jobs.length && libraryState.tab === "review") {
      box.innerHTML = `<div class="card empty">${icon("checkCircle")}<h3>${libraryState.q ? "Nenhuma vaga encontrada" : "Nada para revisar"}</h3>
        <p>As vagas importadas do feed do Instagram aparecem aqui para você revisar antes de publicar.</p>
        <a class="btn secondary" ${need("instagram.ver")} href="#/instagram">${icon("instagram")}Perfis do Instagram</a></div>`;
      return;
    }
    if (!jobs.length) {
      const fresh = libraryState.tab === "active" && !libraryState.q;
      box.innerHTML = isOffer
        ? `<div class="card empty">${icon("bag")}<h3>${libraryState.q ? "Nenhuma oferta encontrada" : libraryState.tab === "archived" ? "Nenhuma oferta arquivada" : "Nenhuma oferta ainda"}</h3>
            <p>${fresh ? "Publique um dos posts prontos da Lomadee, ou adicione um produto da Shopee pelo link." : ""}</p>
            ${fresh ? `<button class="btn" id="empty-new" ${needEdit(area)}>${icon("plus")}Adicionar oferta</button>` : ""}</div>`
        : isPost
        ? `<div class="card empty">${icon("megaphone")}<h3>${libraryState.q ? "Nenhum post encontrado" : libraryState.tab === "archived" ? "Nenhum post arquivado" : "Nenhum post ainda"}</h3>
            <p>${fresh ? "Crie avisos, dicas de carreira ou divulgações. A IA escreve o texto e cria a arte para você." : ""}</p>
            ${fresh ? `<button class="btn" id="empty-new" ${needEdit(area)}>${icon("plus")}Criar primeiro post</button>` : ""}</div>`
        : `<div class="card empty">${icon("library")}<h3>${libraryState.q ? "Nenhuma vaga encontrada" : libraryState.tab === "archived" ? "Nenhuma vaga arquivada" : "Sua biblioteca está vazia"}</h3>
            <p>${fresh ? "Cadastre uma vaga com imagem e/ou texto. A IA completa o que faltar." : ""}</p>
            ${fresh ? `<button class="btn" id="empty-new" ${needEdit(area)}>${icon("plus")}Cadastrar primeira vaga</button>` : ""}</div>`;
      $("#empty-new", box)?.addEventListener("click", () => (isOffer ? openOfferAdd() : openJobEditor(null, { kind })));
      return;
    }
    box.innerHTML = `<div class="jobs">${jobs.map(jobCard).join("")}</div>`;
    // Texto da IA a caminho: atualiza a lista quando não houver uma janela aberta
    clearTimeout(pollTimer);
    if (jobs.some((j) => j.ai_text === "pending")) {
      const again = () => {
        if (!box.isConnected) return;
        if ($("#modal-root").children.length || document.activeElement?.closest?.(".job")) pollTimer = setTimeout(again, 5000);
        else view._reload();
      };
      pollTimer = setTimeout(again, 5000);
    }
    $$("[data-action]", box).forEach((b) => (b.onclick = (e) => {
      e.preventDefault();
      jobAction(b.dataset.action, Number(b.dataset.id), b, jobs.find((j) => j.id === Number(b.dataset.id)));
    }));
    $$("[data-status-for]", box).forEach((sel) => (sel.onchange = async () => {
      const id = Number(sel.dataset.statusFor);
      const previous = sel.dataset.current;
      sel.disabled = true;
      let changed = false;
      try {
        changed = await setJobStatus(id, sel.value);
      } catch (err) {
        toast(err.message, "error");
      }
      if (changed) renderLibrary(view, kind, { origin });
      else {
        sel.value = previous;
        sel.disabled = false;
      }
    }));
  }

  async function jobAction(action, id, btn, job) {
    if (action === "publish") return openPublish({ jobId: id });
    if (action === "edit") return openJobEditor(id);
    if (action === "schedules") return openJobSchedules(id, job?.title || "");
    if (action === "approve") {
      return withBusy(btn, async () => {
        const r = await api(`/jobs/${id}/approve`, { method: "POST" });
        toast("Vaga aprovada e disponível para publicar.", "success");
        autoToast(r.auto);
        renderLibrary(view, kind, { origin });
      });
    }
    if (action === "discard") {
      return withBusy(btn, async () => {
        if (await setJobStatus(id, "archived")) renderLibrary(view, kind, { origin });
      });
    }
    if (action === "archive" || action === "unarchive") {
      await withBusy(btn, async () => {
        if (await setJobStatus(id, action === "archive" ? "archived" : "active")) renderLibrary(view, kind, { origin });
      });
    }
    if (action === "delete") {
      const noun = isOffer ? "oferta" : isPost ? "post" : "vaga";
      const ok = await confirmDialog({ title: `Excluir ${noun}`, message: `${isPost && !isOffer ? "O post será removido" : `A ${noun} será removida`} da biblioteca. O histórico de envios é mantido. Deseja continuar?`, confirm: "Excluir", danger: true });
      if (!ok) return;
      await withBusy(btn, async () => {
        await api(`/jobs/${id}`, { method: "DELETE" });
        toast(isOffer ? "Oferta excluída." : isPost ? "Post excluído." : "Vaga excluída.", "success");
        loadJobs();
      });
    }
  }

  view._reload = () => Promise.all([loadTagFilter(), loadJobs(), loadMissingTexts()]);
  await view._reload().catch((err) => toast(err.message, "error"));
}

function jobCard(j) {
  const isPost = j.kind === "post";
  const isOffer = j.kind === "offer";
  const badges = [];
  if (j.next_scheduled_at) badges.push(`<button class="badge brand badge-btn" data-action="schedules" data-id="${j.id}" title="Ver, alterar data ou cancelar agendamentos" ${can("envios.ver") ? "" : "disabled"}>${icon("clock").replace("<svg", '<svg width="12" height="12"')} ${esc(fmtDate(j.next_scheduled_at))}</button>`);
  if (j.times_sent) badges.push(`<span class="badge ok">${isPost ? "Publicado" : "Publicada"} ${j.times_sent}x</span>`);
  else if (j.status !== "review") badges.push(`<span class="badge">${isPost ? "Nunca publicado" : "Nunca publicada"}</span>`);
  if (!j.image) badges.push(`<span class="badge warn">Sem imagem</span>`);
  if (!j.text) badges.push(`<span class="badge warn">Sem texto</span>`);
  if (j.status === "review" && aiTextBadge(j)) badges.push(aiTextBadge(j));
  const archived = j.status === "archived";
  const review = j.status === "review";
  const edit = canEdit(areaOf(j));
  const approve = edit && (j.kind !== "job" || can("publicar")); // aprovar uma vaga já a libera para publicação
  if (j.duplicate_of && review) badges.unshift(`<span class="badge danger" title="Imagem muito parecida com: ${esc(j.duplicate_title || "vaga removida")}">Possível duplicata de #${j.duplicate_of}</span>`);
  const source = j.source === "instagram"
    ? `<a class="source-tag" href="${esc(j.source_url || `https://instagram.com/${j.source_username}`)}" target="_blank" rel="noopener" title="Ver publicação original">${icon("instagram")}@${esc(j.source_username)}${j.source_posted_at ? ` · ${esc(fmtDate(j.source_posted_at))}` : ""}</a>`
    : j.source === "mascote"
    ? mascoteSourceTag(j)
    : "";
  return `
    <article class="card job">
      <div class="job-thumb ${j.image ? "" : "no-image"}" data-action="edit" data-id="${j.id}">
        ${j.image ? `<img src="${imgUrl(j.image)}" alt="" loading="lazy">` : `<div class="noimg">${waFormat(j.text.slice(0, 400))}</div>`}
      </div>
      <div class="job-body">
        ${source}
        ${(j.tags || j.source_tags)?.length ? `<div class="src-tags">${(j.tags || j.source_tags).map((t) => tagChip(t)).join("")}</div>` : ""}
        <h3>${esc(j.title)}</h3>
        ${isOffer ? offerSummary(j.offer) : isPost ? "" : `<div class="job-meta">${esc([j.company, j.location].filter(Boolean).join(" · ") || "Empresa/local não informados")}</div>`}
        <div class="job-badges">${badges.join("")}</div>
        <div class="job-foot">
          <span class="small muted" title="Última atualização">${icon("refresh").replace("<svg", '<svg width="12" height="12" style="vertical-align:-1px"')} ${esc(fmtDate(j.updated_at))}</span>
          <select class="status-select ${j.status}" data-status-for="${j.id}" data-current="${j.status}" title="Alterar status" ${edit ? "" : "disabled"}>
            ${statusOptions(j.kind, j.status, approve)}
          </select>
        </div>
      </div>
      <div class="job-actions">
        ${!edit
          ? `${j.status === "active" ? `<button class="btn soft sm" ${need("publicar")} data-action="publish" data-id="${j.id}">${icon("send")}Publicar</button>` : ""}
             <button class="btn secondary sm" data-action="edit" data-id="${j.id}">Ver</button>`
          : review
          ? `<button class="btn soft sm" data-action="edit" data-id="${j.id}">${icon("edit")}Revisar</button>
             <button class="btn secondary sm" ${need("publicar")} data-action="approve" data-id="${j.id}" title="Aprovar sem editar">${icon("check")}</button>
             <button class="btn danger sm" data-action="discard" data-id="${j.id}" title="Descartar">${icon("x")}</button>`
          : archived
          ? `${approve ? `<button class="btn secondary sm" data-action="unarchive" data-id="${j.id}">${icon("refresh")}Restaurar</button>` : `<button class="btn secondary sm" data-action="edit" data-id="${j.id}">${icon("edit")}Editar</button>`}
             <button class="btn danger sm" ${need("excluir")} data-action="delete" data-id="${j.id}" title="Excluir">${icon("trash")}</button>`
          : `<button class="btn soft sm" ${need("publicar")} data-action="publish" data-id="${j.id}">${icon("send")}Publicar</button>
             <button class="btn secondary sm" data-action="edit" data-id="${j.id}" title="Editar">${icon("edit")}</button>
             ${j.next_scheduled_at ? `<button class="btn secondary sm" ${need("envios.ver")} data-action="schedules" data-id="${j.id}" title="Agendamentos (alterar data ou cancelar)">${icon("calendar")}</button>` : ""}
             <button class="btn secondary sm" data-action="archive" data-id="${j.id}" title="Arquivar">${icon("archive")}</button>`}
      </div>
    </article>`;
}

/** Linha de origem das vagas do Mascote: fonte, origem e data da publicação original. */
function mascoteSourceTag(j) {
  const label = [j.source_name || "Mascote", j.source_origin].filter(Boolean).join(" · ");
  const inner = `${icon("bot")}<span class="src-label">${esc(label)}</span>${j.source_posted_at ? `<span class="src-date"> · ${esc(fmtDate(j.source_posted_at))}</span>` : ""}`;
  return j.source_url
    ? `<a class="source-tag mascote" href="${esc(j.source_url)}" target="_blank" rel="noopener" title="Ver publicação original: ${esc(label)}">${inner}</a>`
    : `<span class="source-tag mascote" title="${esc(label)}">${inner}</span>`;
}

/** Preço, desconto e comissão no card da oferta. */
function offerSummary(o) {
  if (!o) return "";
  const ended = o.period_end && new Date(o.period_end).getTime() < Date.now();
  return `<div class="offer-line">
      ${o.price != null ? `<strong class="offer-price">${fmtBrl(o.price)}</strong>` : ""}
      ${o.original_price ? `<s class="small muted">${fmtBrl(o.original_price)}</s>` : ""}
      ${o.discount_rate ? `<span class="badge danger">-${o.discount_rate}%</span>` : ""}
    </div>
    <div class="small muted offer-meta">${[
      o.commission_rate != null ? `Comissão ${fmtPct(o.commission_rate)}${o.commission ? ` (~${fmtBrl(o.commission)})` : ""}` : o.platform === "manual" ? "Cadastro manual" : "",
      o.checked_at ? `atualizado ${fmtRelative(o.checked_at)}` : "",
    ].filter(Boolean).map(esc).join(" · ")}${ended ? ' · <span style="color:var(--danger)">campanha encerrada</span>' : ""}</div>`;
}

function reloadView() {
  const view = $("#view");
  if (!view) return;
  if (view._reload) view._reload();
  else ROUTES[currentRoute()].render(view);
}

// ------------------------------------------------------------------ editor de vaga
async function openJobEditor(id, { kind: newKind = "job" } = {}) {
  let job = { title: "", company: "", location: "", text: "", image: null, kind: newKind };
  if (id) {
    try {
      job = await api(`/jobs/${id}`);
    } catch (err) {
      return toast(err.message, "error");
    }
  }
  const settings = await loadSettings().catch(() => null);
  const draft = { ...job };
  const imageHistory = [];
  const kind = job.kind || "job";
  const editable = canEdit(id ? areaOf(job) : contentArea(kind, false));
  const isReview = job.status === "review" && kind !== "offer"; // oferta em "review" é um post pronto: não passa por revisão
  const isPost = kind !== "job"; // posts e ofertas: sem empresa/local e sem revisão
  const isOffer = kind === "offer";
  const offer = isOffer ? job.offer || null : null;
  const fromInstagram = job.source === "instagram";
  const defaultProvider = settings?.image_provider?.value || "card";
  const canDraw = aiReady(settings, "openai"); // ilustração e restauração com IA
  // Modelos salvos (Modelos de IA) para este tipo de publicação
  const templates = isOffer || !editable ? [] : await api("/templates").then((all) => all.filter((t) => t.kind === kind)).catch(() => []);
  const imageTpls = templates.filter((t) => t.type === "image");
  const textTpls = templates.filter((t) => t.type === "text");
  const tplReady = (t) => aiReady(settings, t.engine);
  const defaultImageTpl = imageTpls.find((t) => t.is_default && tplReady(t)) || null;
  const defaultTextTpl = textTpls.find((t) => t.is_default);

  const foldOpen = isNarrow() ? "" : "open"; // no celular as ferramentas de imagem abrem com um toque
  const m = openModal(`
    <div class="modal-head"><h2>${!editable ? esc(job.title) : isOffer ? "Editar oferta" : isPost ? (id ? "Editar post" : "Novo post") : id ? "Editar vaga" : "Nova vaga"}</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
    <div class="modal-body ${editable ? "" : "read-only"}">
      ${kind === "post" && !id ? `<div class="source-banner">${icon("megaphone")}<div style="flex:1">Posts que não são vagas: avisos para o grupo, dicas de carreira, divulgação de cursos, eventos ou do seu site. Escreva o texto (ou peça para a IA) e, se quiser, gere uma arte.</div></div>` : ""}
      ${fromInstagram ? `<div class="source-banner">
        ${icon("instagram")}<div style="flex:1">Importada do feed de <strong>@${esc(job.source_username)}</strong>${job.source_posted_at ? `, publicada em ${esc(fmtDate(job.source_posted_at))}` : ""}.
        ${isReview && canEdit(areaOf(job)) && can("publicar") ? "Revise a imagem e o texto e clique em <strong>Aprovar</strong> para liberar a publicação." : ""}</div>
        ${job.source_url ? `<a class="btn secondary sm" href="${esc(job.source_url)}" target="_blank" rel="noopener">${icon("external")}Ver original</a>` : ""}
      </div>` : ""}
      ${job.source === "mascote" ? mascoteBanner(job, isReview) : ""}
      ${isReview && job.duplicate_of ? `<div class="dup-banner">A imagem é muito parecida com a vaga <strong>#${job.duplicate_of}${job.duplicate_title ? ` — ${esc(job.duplicate_title)}` : ""}</strong>.${editable ? " Se for a mesma vaga, clique em <strong>Descartar</strong>." : ""} ${job.duplicate_title ? `<button type="button" class="link-btn" id="open-dup">Abrir a outra vaga</button>` : ""}</div>` : ""}
      <div class="editor">
        <div>
          <div class="label" style="margin-bottom:6px">${isOffer ? "Imagem da oferta" : isPost ? "Imagem do post (opcional no WhatsApp, obrigatória no Instagram)" : "Imagem da vaga"}</div>
          <div class="dropzone" id="dz" tabindex="0"></div>
          <input type="file" id="file" accept="image/*" hidden>
          <div class="image-actions">
            <button class="btn secondary sm" id="pick">${icon("upload")}Enviar imagem</button>
            <button class="btn danger sm hidden" id="rm-img">${icon("trash")}Remover</button>
            <button class="btn ghost sm hidden" id="undo-img" title="Voltar para a imagem anterior">${icon("undo")}Desfazer</button>
          </div>
          <details class="enh-box fold hidden" id="enh-box" ${foldOpen}>
            <summary class="label">${icon("wand")}Melhorar qualidade</summary>
            <div class="small muted" style="margin-bottom:10px">Para imagens borradas ou pequenas, como as do feed do Instagram.</div>
            <div class="row">
              <select id="enh-mode" style="flex:1">
                <option value="local">Nitidez e ampliação (rápido, mantém o conteúdo)</option>
                ${can("ia") ? `<option value="ai" ${canDraw ? "" : "disabled"}>Restauração com IA${canDraw ? "" : " — configure a chave"}</option>` : ""}
              </select>
              <button class="btn secondary sm" id="enh">${icon("wand")}Melhorar</button>
            </div>
            <div class="small" id="enh-info" style="margin-top:8px"></div>
          </details>
          ${isOffer ? `<div class="ai-box" style="margin-top:14px">
            <div class="label" style="margin-bottom:4px">${smallIcon("image")} Imagem da oferta</div>
            <div class="small muted" style="margin-bottom:10px">Troque entre a foto do produto e a arte com preço e desconto. Não usa IA (sem custo).</div>
            <div class="row">
              <button class="btn secondary sm" id="of-photo">${icon("image")}Foto do produto</button>
              <button class="btn secondary sm" id="of-card">${icon("tag")}Arte com preço</button>
            </div>
          </div>` : `<details class="ai-box fold" ${need("ia")} style="margin-top:14px" ${draft.image ? foldOpen : "open"}>
            <summary class="label">${icon("sparkles")}Gerar imagem com IA</summary>
            <div class="small muted" style="margin-bottom:10px">Cria uma arte a partir do texto ${isPost ? "do post" : "da vaga"}.</div>
            <div class="row">
              <select id="provider" style="flex:1">
                <option value="card" ${!defaultImageTpl && defaultProvider === "card" ? "selected" : ""}>Arte padrão da marca</option>
                <option value="openai" ${!defaultImageTpl && defaultProvider === "openai" ? "selected" : ""} ${canDraw ? "" : "disabled"}>Ilustração com IA${canDraw ? "" : " — configure a chave"}</option>
                ${imageTpls.length ? `<optgroup label="Seus modelos">${imageTpls.map((t) => `<option value="tpl:${t.id}" ${defaultImageTpl?.id === t.id ? "selected" : ""} ${tplReady(t) ? "" : "disabled"}>${esc(t.name)} · ${tplEngine(t.engine, settings).short}${t.is_default ? " ★" : ""}${tplReady(t) ? "" : " — configure a chave"}</option>`).join("")}</optgroup>` : ""}
              </select>
              <button class="btn ai sm" id="gen-img">${icon("sparkles")}Gerar</button>
            </div>
            <div class="small" style="margin-top:8px"><a class="link-btn small" ${need("modelos.ver")} href="#/modelos" target="_blank" rel="noopener">${imageTpls.length ? "Gerenciar modelos de imagem" : "Criar um modelo de imagem com o seu padrão"}</a></div>
          </details>`}
        </div>
        <div>
          ${isOffer ? offerEditorBox(offer) : ""}
          ${isPost
            ? `<div class="field"><label for="title">Título *</label><input id="title" type="text" value="${esc(draft.title)}" placeholder="${isOffer ? "Nome curto do produto" : "Ex.: Dica de currículo, Aviso do grupo"}"><span class="hint">Serve para organizar a biblioteca e o histórico; não é enviado.</span></div>`
            : `<div class="field"><label for="title">Título / cargo *</label><input id="title" type="text" value="${esc(draft.title)}" placeholder="Ex.: Auxiliar Administrativo"></div>
          <div class="grid-2">
            <div class="field"><label for="company">Empresa</label><input id="company" type="text" value="${esc(draft.company || "")}"></div>
            <div class="field"><label for="location">Local</label><input id="location" type="text" value="${esc(draft.location || "")}" placeholder="Cidade - UF ou Remoto"></div>
          </div>
          <div class="field"><label for="job-tags">Tags</label>
            <input id="job-tags" type="text" value="${esc((job.job_tags || []).map((t) => t.name).join(", "))}" placeholder="Ex.: Dourados/MS, Indústria">
            <span class="hint">Separe por vírgula. Servem para filtrar a biblioteca e para a automação do Instagram por tag.${job.source_tags?.length ? ` Herdadas do perfil do Instagram: ${job.source_tags.map((t) => tagChip(t)).join(" ")}` : ""}</span></div>`}
          <div class="ai-box" ${need("ia")}>
            <div class="row">
              <div style="flex:1;min-width:200px">
                <div class="label">${icon("sparkles").replace("<svg", '<svg width="15" height="15" style="vertical-align:-2px"')} Texto com IA</div>
                <div class="small muted" id="ai-text-hint"></div>
              </div>
              <button class="btn ai sm" id="gen-text">${icon("sparkles")}<span>Gerar texto</span></button>
            </div>
            ${!isOffer ? `<div class="row tpl-pick" style="margin-top:10px">
              <label for="text-tpl" class="small muted" style="white-space:nowrap">Modelo</label>
              <select id="text-tpl" style="flex:1">
                <option value="system">Padrão do sistema</option>
                ${textTpls.map((t) => `<option value="${t.id}" ${defaultTextTpl?.id === t.id ? "selected" : ""}>${esc(t.name)}${t.is_default ? " ★" : ""}</option>`).join("")}
              </select>
              <a class="link-btn small" ${need("modelos.ver")} href="#/modelos" target="_blank" rel="noopener">${textTpls.length ? "Gerenciar" : "Criar modelo"}</a>
            </div>` : ""}
            <input type="text" id="instructions" placeholder="${isOffer ? "Instruções opcionais (ex.: destacar que é ótimo para presente, tom mais divertido…)" : isPost ? "Sobre o que é o post? (ex.: divulgar o site vagacerta.tedsptech.com com 3 benefícios)" : "Instruções opcionais (ex.: destacar que é para PCD, tom mais formal…)"}" style="margin-top:10px">
          </div>
          <div class="field">
            <div class="row"><label for="text">Texto da publicação</label><span class="spacer"></span>
              <button type="button" class="link-btn hidden" id="restore-caption">${icon("undo").replace("<svg", '<svg width="13" height="13" style="vertical-align:-2px"')} ${job.source === "mascote" ? "Texto original recebido" : "Legenda original do Instagram"}</button>
              <span class="small muted" id="count"></span></div>
            <div class="mp-note hidden" id="ai-wait"><span class="spin"></span> A IA está escrevendo o texto desta vaga. Ele aparece aqui em instantes.</div>
            <textarea id="text" rows="12" placeholder="${isOffer ? "Texto da oferta com o preço e o link de afiliado." : isPost ? "Escreva o post, ou descreva o assunto acima e clique em Gerar texto." : "Cole aqui o texto da vaga, ou envie a imagem e gere o texto com IA."}">${esc(draft.text)}</textarea>
            <span class="hint">Formatação do WhatsApp: *negrito*, _itálico_, ~riscado~.</span>
          </div>
          <div class="label" style="margin-bottom:6px">Pré-visualização</div>
          <div class="wa"><div class="wa-bubble" id="preview"></div></div>
          ${id && can("envios.ver") ? `<div class="row" style="margin:20px 0 6px"><span class="label">Agendamentos ${isOffer ? "desta oferta" : isPost ? "deste post" : "desta vaga"}</span><span class="spacer"></span>
              ${job.status === "active" ? `<button type="button" class="btn ghost sm" id="new-sched" ${need("publicar")}>${icon("plus")}Novo agendamento</button>` : ""}</div>
            <div class="sched-box" id="job-scheds"><div class="small muted">Carregando…</div></div>` : ""}
        </div>
      </div>
    </div>
    <div class="modal-foot">
      ${id && editable ? `<label class="foot-status">Status
          <select id="job-status">${statusOptions(kind, job.status, isPost || can("publicar"))}</select>
        </label>` : ""}
      ${!editable
        ? `<button class="btn secondary" data-close>Fechar</button>`
        : isReview
        ? `<button class="btn danger" id="discard">${icon("x")}Descartar</button>
           <button class="btn secondary" data-close>Cancelar</button>
           <button class="btn ${can("publicar") ? "secondary" : ""}" id="save">Salvar<span class="only-wide"> sem aprovar</span></button>
           <button class="btn secondary" id="approve" ${need("publicar")}>${icon("check")}Aprovar</button>
           <button class="btn" id="save-publish" ${need("publicar")}>${icon("send")}Aprovar e publicar</button>`
        : `<button class="btn secondary" data-close>Cancelar</button>
           <button class="btn ${can("publicar") ? "secondary" : ""}" id="save">${isOffer ? "Salvar oferta" : isPost ? "Salvar post" : !id && !can("publicar") ? "Enviar para revisão" : "Salvar na biblioteca"}</button>
           <button class="btn" id="save-publish" ${need("publicar")}>${icon("send")}Salvar e publicar</button>`}
    </div>`);
  const el = m.el;
  const f = (s) => $(s, el);

  function syncImage(busyMsg) {
    const dz = f("#dz");
    dz.classList.toggle("has-image", Boolean(draft.image));
    dz.innerHTML = draft.image
      ? `<img src="${imgUrl(draft.image)}" alt="Imagem da vaga">`
      : `${icon("image")}<strong style="color:var(--text)">Arraste a imagem da vaga aqui</strong><span class="small">ou clique para escolher (JPG, PNG, WEBP)</span>`;
    if (busyMsg) dz.insertAdjacentHTML("beforeend", `<div class="busy"><span class="spin"></span>${esc(busyMsg)}</div>`);
    f("#rm-img").classList.toggle("hidden", !draft.image);
    f("#undo-img").classList.toggle("hidden", !imageHistory.length);
    f("#enh-box").classList.toggle("hidden", !draft.image);
    f("#pick").innerHTML = `${icon("upload")}${draft.image ? "Trocar imagem" : "Enviar imagem"}`;
    syncHints();
    syncPreview();
  }
  function syncHints() {
    const hasText = f("#text").value.trim().length > 0;
    const hasInstructions = f("#instructions").value.trim().length > 0;
    f("#ai-text-hint").textContent = isOffer
      ? "Reescreve a divulgação mantendo o preço e o link."
      : isPost
      ? hasText ? "Reescreve e formata o post para o WhatsApp." : draft.image ? "Lê a imagem e escreve o post." : "Descreva o assunto no campo abaixo e a IA escreve o post."
      : draft.image
      ? hasText ? "Reescreve o texto usando a imagem e o texto atual." : "Lê a imagem da vaga e escreve a publicação."
      : hasText ? "Melhora e formata o texto atual para o WhatsApp." : "Envie uma imagem ou cole um texto para usar a IA.";
    f("#gen-text").disabled = isOffer ? !hasText : !draft.image && !hasText && !(isPost && hasInstructions);
    if (f("#gen-img")) {
      f("#gen-img").disabled = !hasText;
      f("#gen-img").title = hasText ? "" : "Escreva ou gere o texto primeiro";
    }
  }
  function setImage(name) {
    if (name === draft.image) return;
    imageHistory.push(draft.image);
    draft.image = name;
  }
  function syncPreview() {
    const text = f("#text").value;
    f("#restore-caption").classList.toggle("hidden", !(job.source_caption && text.trim() !== job.source_caption.trim()));
    f("#count").textContent = `${text.length} caracteres`;
    f("#preview").innerHTML = `${draft.image ? `<img src="${imgUrl(draft.image)}" alt="">` : ""}<div class="wa-text">${waFormat(text) || '<span class="muted">O texto aparecerá aqui…</span>'}</div><div class="wa-time">agora</div>`;
  }

  async function uploadFile(file) {
    if (!editable) return;
    if (!file || !file.type.startsWith("image/")) return toast("Escolha um arquivo de imagem.", "error");
    syncImage("Enviando imagem…");
    try {
      const form = new FormData();
      form.append("image", file);
      const { image } = await api("/uploads", { method: "POST", form });
      setImage(image);
    } catch (err) {
      toast(err.message, "error");
    }
    syncImage();
  }

  const dz = f("#dz");
  if (!editable) $$(".modal-body input, .modal-body textarea, .modal-body select", el).forEach((i) => (i.disabled = true));
  dz.onclick = () => f("#file").click();
  dz.onkeydown = (e) => (e.key === "Enter" || e.key === " ") && f("#file").click();
  f("#pick").onclick = () => f("#file").click();
  f("#file").onchange = (e) => uploadFile(e.target.files[0]);
  dz.ondragover = (e) => {
    e.preventDefault();
    dz.classList.add("drag");
  };
  dz.ondragleave = () => dz.classList.remove("drag");
  dz.ondrop = (e) => {
    e.preventDefault();
    dz.classList.remove("drag");
    uploadFile(e.dataTransfer.files[0]);
  };
  el.addEventListener("paste", (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
    if (item) uploadFile(item.getAsFile());
  });
  f("#rm-img").onclick = () => {
    setImage(null);
    syncImage();
  };
  f("#undo-img").onclick = () => {
    draft.image = imageHistory.pop() ?? null;
    f("#enh-info").textContent = "";
    syncImage();
  };
  f("#restore-caption").onclick = () => {
    f("#text").value = job.source_caption;
    syncHints();
    syncPreview();
  };
  f("#enh").onclick = async (e) => {
    const mode = f("#enh-mode").value;
    syncImage(mode === "ai" ? "Restaurando com IA (pode levar até 1 min)…" : "Melhorando a imagem…");
    const res = await withBusy(e.currentTarget, () =>
      api("/images/enhance", { method: "POST", body: { image: draft.image, mode } }), "Melhorando…");
    if (res) {
      setImage(res.image);
      const info = f("#enh-info");
      info.style.color = "var(--ok)";
      info.textContent = `Pronto: ${res.before.width}×${res.before.height} → ${res.after.width}×${res.after.height}px.${mode === "ai" ? " Confira se o texto da imagem continua correto." : ""} Use "Desfazer" para voltar.`;
      toast("Imagem melhorada.", "success");
    }
    syncImage();
  };
  f("#text").oninput = () => {
    syncHints();
    syncPreview();
  };
  f("#instructions").oninput = () => syncHints();

  f("#gen-text").onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const current = f("#text").value;
      const result = await api("/ai/text", {
        method: "POST",
        body: { image: draft.image, text: current, instructions: f("#instructions").value, kind, ...(f("#text-tpl") ? { template_id: f("#text-tpl").value } : {}) },
      });
      f("#text").value = result.text;
      if (!f("#title").value.trim() && result.title) f("#title").value = result.title;
      if (f("#company") && !f("#company").value.trim() && result.company) f("#company").value = result.company;
      if (f("#location") && !f("#location").value.trim() && result.location) f("#location").value = result.location;
      syncHints();
      syncPreview();
      toast(result.template ? `Texto gerado com o modelo "${result.template.name}". Revise antes de salvar.` : "Texto gerado! Revise antes de salvar.", "success");
    }, "Gerando…");

  if (isOffer) bindOfferEditor({ f, id, offer, draft, setImage, syncImage, syncHints, syncPreview });
  if (f("#gen-img")) f("#gen-img").onclick = async (e) => {
    if (draft.image) {
      const ok = await confirmDialog({ title: "Substituir imagem?", message: "A imagem atual será substituída pela arte gerada com IA.", confirm: "Gerar nova imagem" });
      if (!ok) return;
    }
    const prev = draft.image;
    syncImage(isPost ? "Criando a arte do post…" : "Criando a arte da vaga…");
    const res = await withBusy(e.currentTarget, () =>
      api("/ai/image", {
        method: "POST",
        body: {
          text: f("#text").value,
          instructions: f("#instructions").value,
          kind,
          ...(f("#provider").value.startsWith("tpl:")
            ? { template_id: f("#provider").value.slice(4) }
            : { provider: f("#provider").value, template_id: "system" }),
        },
      }), "Gerando…");
    draft.image = prev;
    if (res?.image) setImage(res.image);
    if (res && !f("#title").value.trim() && res.card?.headline) f("#title").value = res.card.headline;
    syncImage();
    if (res) toast(res.template ? `Imagem gerada com o modelo "${res.template.name}".${res.template.engine === "svg" ? "" : " Confira os textos da arte."}` : "Imagem gerada!", "success");
  };

  async function save(btn, thenPublish, approve = false) {
    const status = approve ? "active" : f("#job-status")?.value;
    const body = {
      title: f("#title").value,
      company: f("#company")?.value || "",
      location: f("#location")?.value || "",
      ...(f("#job-tags") ? { tags: f("#job-tags").value } : {}),
      text: f("#text").value,
      image: draft.image,
      approve,
      kind,
      ...(status ? { status } : {}),
    };
    if (thenPublish && status && status !== "active" && !(isOffer && status === "review")) {
      return toast(kind === "post" ? 'Para publicar, o status precisa ser "Ativo".' : isOffer ? 'Para publicar, o status precisa ser "Ativa".' : 'Para publicar, o status precisa ser "Aprovada".', "error");
    }
    const saved = await withBusy(btn, async () => {
      if (isOffer) await api(`/offers/${id}`, { method: "PUT", body: offerFormData(f) });
      return withScheduleConfirm((extra) =>
        id ? api(`/jobs/${id}`, { method: "PUT", body: { ...body, ...extra } }) : api("/jobs", { method: "POST", body })
      );
    });
    if (!saved) return;
    m.close();
    toast(isOffer ? "Oferta atualizada." : isPost ? (id ? "Post atualizado." : "Post salvo.") : approve ? "Vaga aprovada." : id ? "Vaga atualizada." : saved.status === "review" ? "Vaga enviada para revisão." : "Vaga adicionada à biblioteca.", "success");
    autoToast(saved.auto);
    if (saved.duplicate) toast(`Atenção: parece igual à vaga "${saved.duplicate.title}" (${saved.duplicate.reason}).`, "error");
    reloadView();
    refreshReviewBadge();
    if (thenPublish) openPublish({ jobId: saved.id });
  }
  f("#save")?.addEventListener("click", (e) => save(e.currentTarget, false));
  f("#save-publish")?.addEventListener("click", (e) => save(e.currentTarget, true, isReview));
  f("#approve")?.addEventListener("click", (e) => save(e.currentTarget, false, true));
  f("#mascote-img")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const found = await withBusy(btn, () => api(`/mascote/jobs/${id}/image`, { method: "POST" }));
    if (!found) return;
    setImage(found.image);
    syncImage();
    btn.remove();
    f("#mascote-noimg")?.remove();
    toast("Imagem encontrada. Salve ou aprove a vaga para guardar.", "success");
  });
  f("#open-dup")?.addEventListener("click", () => openJobEditor(job.duplicate_of));
  f("#discard")?.addEventListener("click", (e) =>
    withBusy(e.currentTarget, async () => {
      if (!(await setJobStatus(id, "archived"))) return;
      m.close();
      reloadView();
      refreshReviewBadge();
    }));
  if (f("#job-scheds")) {
    renderJobSchedules(f("#job-scheds"), id, { onChange: reloadView }).catch((err) => toast(err.message, "error"));
    f("#new-sched")?.addEventListener("click", () => openPublish({ jobId: id }));
  }
  f("#job-status")?.addEventListener("change", (e) => {
    const label = f("#save");
    const labels = isOffer ? OFFER_STATUS : isPost ? POST_STATUS : JOB_STATUS;
    if (label && !isReview) label.textContent = e.target.value === job.status ? (isOffer ? "Salvar oferta" : isPost ? "Salvar post" : "Salvar na biblioteca") : `Salvar como "${labels[e.target.value]}"`;
  });

  // Texto da IA ainda na fila: entra sozinho no campo, se ninguém tiver mexido nele
  if (isReview && job.ai_text === "pending") {
    f("#ai-wait").classList.remove("hidden");
    (async () => {
      while (el.isConnected && f("#text").value === job.text) {
        await new Promise((r) => setTimeout(r, 2500));
        const fresh = await api(`/jobs/${id}`).catch(() => null);
        if (!fresh || fresh.ai_text === "pending") continue;
        if (el.isConnected && f("#text").value === job.text) {
          f("#text").value = fresh.text;
          if (!f("#company").value.trim()) f("#company").value = fresh.company || "";
          if (!f("#location").value.trim()) f("#location").value = fresh.location || "";
          syncHints();
          syncPreview();
        }
        break;
      }
      f("#ai-wait")?.classList.add("hidden");
    })();
  }

  syncImage();
  if (!isTouch() && editable) setTimeout(() => f("#title").focus(), 50);
}

// ------------------------------------------------------------------ vagas do mascote
const MASCOTE_FIELDS = [
  ["tipo", "Tipo"], ["titulo", "Título"], ["empresa", "Empresa"], ["cidade", "Cidade"], ["fonte", "Fonte"],
  ["origem", "Origem"], ["data_publicacao", "Publicada em"], ["link_post", "Link do post"], ["imagem", "Imagem"], ["descricao", "Descrição"],
];

/** Faixa do editor com a origem da vaga captada e todos os dados recebidos do n8n. */
function mascoteBanner(job, isReview) {
  const data = job.mascote?.data || {};
  const keys = [...MASCOTE_FIELDS.map(([k]) => k), ...Object.keys(data).filter((k) => !MASCOTE_FIELDS.some(([f]) => f === k))];
  const value = (k) => {
    const v = data[k];
    if (v == null || v === "") return "";
    if (typeof v === "object") return `<code>${esc(JSON.stringify(v))}</code>`;
    const text = String(v);
    if (/^https?:\/\//i.test(text)) return `<a href="${esc(text)}" target="_blank" rel="noopener">${esc(text.length > 70 ? `${text.slice(0, 70)}…` : text)}</a>`;
    if (k === "data_publicacao" && !Number.isNaN(Date.parse(text))) return `${esc(fmtDate(text))} <span class="muted">(${esc(text)})</span>`;
    return esc(text);
  };
  const rows = keys.map((k) => [k, value(k)]).filter(([, v]) => v);
  const label = MASCOTE_FIELDS.reduce((acc, [k, l]) => ({ ...acc, [k]: l }), {});
  return `<div class="source-banner mascote">
    ${icon("bot")}<div style="flex:1;min-width:0">Captada pelo Mascote${job.source_name ? ` no <strong>${esc(job.source_name)}</strong>` : ""}${job.source_origin ? ` (${esc(job.source_origin)})` : ""}${job.source_posted_at ? `, publicada em ${esc(fmtDate(job.source_posted_at))}` : ""}.
      ${isReview && canEdit(areaOf(job)) && can("publicar") ? "Revise a imagem e o texto e clique em <strong>Aprovar</strong> para liberar a publicação." : ""}
      ${!job.image && job.source_image_url ? `<div class="small" id="mascote-noimg" style="margin-top:4px">A vaga está sem a imagem original. Clique em <strong>Buscar imagem</strong>. Se ela não estiver aberta ao público (comum em grupos do Facebook), abra em <strong>Ver imagem</strong>, salve e envie aqui, ou gere uma arte com IA.</div>` : ""}
      ${rows.length ? `<details class="mascote-data"><summary>Dados recebidos${job.mascote?.received_at ? ` em ${esc(fmtDate(job.mascote.received_at))}` : ""}</summary>
        <dl>${rows.map(([k, v]) => `<dt>${esc(label[k] || k)}</dt><dd>${v}</dd>`).join("")}</dl></details>` : ""}
    </div>
    <div class="banner-actions">
      ${job.source_image_url ? `<button type="button" class="btn ${job.image ? "secondary " : ""}sm" ${needEdit("mascote")} id="mascote-img">${icon("refresh")}${job.image ? "Buscar imagem de novo" : "Buscar imagem"}</button>` : ""}
      ${job.source_url ? `<a class="btn secondary sm" href="${esc(job.source_url)}" target="_blank" rel="noopener">${icon("external")}Ver original</a>` : ""}
      ${job.source_image_url ? `<a class="btn secondary sm" href="${esc(job.source_image_url)}" target="_blank" rel="noopener">${icon("image")}Ver imagem</a>` : ""}
    </div>
  </div>`;
}

/** Diálogo com o endereço e o token que o workflow do n8n usa para entregar as vagas. */
async function openMascoteConnection() {
  const m = openModal(`
    <div class="modal-head"><h2>Conexão com o n8n</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
    <div class="modal-body" id="mc-body"><div class="muted">Carregando…</div></div>
    <div class="modal-foot"><button class="btn secondary" data-close>Fechar</button></div>`, { narrow: true });
  const body = $("#mc-body", m.el);
  const statusLabel = { imported: "Importada", duplicate: "Duplicada", already: "Repetida" };
  async function load() {
    const info = await api("/mascote/info");
    body.innerHTML = `
      <p class="small muted" style="margin-top:0">O workflow <strong>Muse Captador de Vagas</strong> envia cada vaga captada para este endereço. As vagas entram em <strong>Para revisar</strong>, com a tag da cidade.</p>
      <div class="field"><label>Endereço (POST)</label>
        <div class="row"><input type="text" readonly value="${esc(info.webhook_url)}" id="mc-url" style="flex:1"><button class="btn secondary sm" id="mc-copy-url">Copiar</button></div></div>
      <div class="field"><label>Token</label>
        ${info.token_set
          ? `<div class="row"><input type="password" readonly value="••••••••••••••••" id="mc-token" style="flex:1"><button class="btn secondary sm" id="mc-show">Mostrar</button><button class="btn secondary sm" id="mc-copy">Copiar</button></div>
             <span class="hint">No n8n, no nó que envia as vagas para a Central, crie uma credencial <strong>Bearer Auth</strong> e cole este token.${info.token_from_env ? " Definido na variável MASCOTE_TOKEN do servidor." : ""}</span>
             ${info.token_from_env ? "" : `<button class="link-btn small" id="mc-new" style="margin-top:6px">Gerar novo token (o anterior para de funcionar)</button>`}`
          : `<p class="small" style="margin:0 0 8px">Nenhum token ainda. Gere um para liberar a entrada das vagas.</p><button class="btn sm" id="mc-new">${icon("zap")}Gerar token</button>`}
      </div>
      <div class="label" style="margin:16px 0 6px">Últimas vagas recebidas</div>
      ${info.recent.length
        ? `<div class="mc-list">${info.recent.map((r) => `<div class="mc-item"><span class="badge ${r.status === "imported" ? "ok" : ""}">${statusLabel[r.status] || esc(r.status)}</span>
            <span class="mc-title">${esc(r.title || "(sem título)")}</span><span class="small muted">${esc(fmtDate(r.received_at))}</span></div>`).join("")}</div>`
        : `<div class="small muted">Nenhuma vaga recebida ainda.</div>`}`;
    const copy = async (text, msg) => {
      try { await navigator.clipboard.writeText(text); toast(msg, "success"); } catch { toast("Não foi possível copiar. Selecione e copie manualmente.", "error"); }
    };
    $("#mc-copy-url", body).onclick = () => copy(info.webhook_url, "Endereço copiado.");
    const reveal = async () => {
      const input = $("#mc-token", body);
      if (input.type === "text") return input.value;
      const { token } = await api("/mascote/token");
      input.type = "text";
      input.value = token;
      return token;
    };
    $("#mc-show", body)?.addEventListener("click", (e) => withBusy(e.currentTarget, reveal));
    $("#mc-copy", body)?.addEventListener("click", async () => copy(await reveal(), "Token copiado. Cole só na credencial do n8n."));
    $("#mc-new", body)?.addEventListener("click", async (e) => {
      if (info.token_set && !(await confirmDialog({ title: "Gerar novo token", message: "O token atual para de funcionar na hora. Depois atualize a credencial no n8n. Continuar?", confirm: "Gerar novo" }))) return;
      await withBusy(e.currentTarget, async () => {
        await api("/mascote/token", { method: "POST" });
        await load();
        await reveal();
        toast("Token gerado. Copie e cole na credencial do n8n.", "success");
      });
    });
  }
  load().catch((err) => (body.innerHTML = `<div class="small" style="color:var(--danger)">${esc(err.message)}</div>`));
}

// ------------------------------------------------------------------ match (vagas do mascote)
/** Selo do texto automático nas vagas do Mascote. */
function aiTextBadge(j) {
  if (j.ai_text === "pending") return `<span class="badge"><span class="spin"></span>IA escrevendo o texto</span>`;
  if (j.ai_text === "failed") return `<span class="badge warn" title="${esc(j.ai_text_error || "")}">Texto original (a IA falhou)</span>`;
  return "";
}

/** Cartão do Match: a arte (ou o texto) ocupa quase tudo e os dados da vaga ficam embaixo. */
function matchCard(j) {
  const badges = [
    j.duplicate_of ? `<span class="badge danger">Possível duplicata de #${j.duplicate_of}</span>` : "",
    aiTextBadge(j),
    j.image ? "" : `<span class="badge warn">Sem imagem</span>`,
  ].join("");
  return `
    <div class="m-stage">
      ${j.image ? `<div class="m-pic"><img class="m-blur" src="${imgUrl(j.image)}" alt="" draggable="false"><img src="${imgUrl(j.image)}" alt="Imagem da vaga ${esc(j.title)}" draggable="false"></div>` : ""}
      <div class="m-read"><div class="wa-bubble"><div class="wa-text">${waFormat(j.text) || '<span class="muted">Sem texto</span>'}</div></div></div>
      <div class="m-stamp no" aria-hidden="true">Arquivar</div>
      <div class="m-stamp yes" aria-hidden="true">Publicar</div>
    </div>
    <div class="m-info">
      ${mascoteSourceTag(j)}
      <h2>${esc(j.title)}</h2>
      <p>${esc([j.company, j.location].filter(Boolean).join(" · ") || "Empresa e cidade não informadas")}</p>
      <div class="m-foot"><div class="m-chips">${(j.tags || []).map((t) => tagChip(t)).join("")}${badges}</div>
        ${j.image ? `<div class="m-switch" role="group" aria-label="Ver"><button type="button" data-face="image">Imagem</button><button type="button" data-face="text">Texto</button></div>` : ""}</div>
    </div>`;
}

// ---- progresso do Match: conta vagas decididas, publicadas ou arquivadas, sem premiar uma escolha mais que a outra
const COMBO_MS = 120_000; // dá tempo de ler cada vaga sem perder a sequência
const matchRun = { combo: 0, at: 0, seen: new Set() };
const PRAISE = {
  publish: ["Certeira!", "Mandou bem!", "No alvo!", "Alguém vai adorar essa", "Boa escolha!", "Tá voando!"],
  archive: ["Boa triagem", "Fila mais leve", "Olho afiado", "Bem decidido", "Limpinho!", "Só fica o que vale"],
};
const pick = (list) => list[(Math.random() * list.length) | 0];
function levelOf({ levels, total }) {
  const i = levels.findLastIndex((l) => total >= l.at);
  const next = levels[i + 1];
  return { name: levels[i].name, next, left: next ? next.at - total : 0, pct: next ? ((total - levels[i].at) / (next.at - levels[i].at)) * 100 : 100 };
}
const weekBars = ({ week, goal }) => {
  const max = Math.max(goal, ...week.map((d) => d.n));
  return `<div class="mg-week" role="img" aria-label="Vagas revisadas nos últimos 7 dias: ${week.map((d) => d.n).join(", ")}">${week.map((d, i) => {
    const label = i === week.length - 1 ? "hoje" : new Date(`${d.day}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short" }).slice(0, 3);
    return `<span class="${d.n >= goal ? "hit" : ""}"><b>${d.n || ""}</b><i style="height:${d.n ? Math.max(6, (d.n / max) * 100) : 0}%"></i><small>${label}</small></span>`;
  }).join("")}</div>`;
};
const levelBar = (stats) => {
  const level = levelOf(stats);
  return `<div class="mg-level-box"><div class="row"><strong>${esc(level.name)}</strong><span class="spacer"></span><span class="small muted">${plural(stats.total, "vaga revisada", "vagas revisadas")}</span></div>
    <div class="mg-bar"><i style="width:${level.pct}%"></i></div>
    <span class="small muted">${level.next ? `${level.left === 1 ? "Falta 1 vaga" : `Faltam ${fmtInt(level.left)} vagas`} para ${esc(level.next.name)}` : "Nível máximo. Respeito!"}</span></div>`;
};

/** Folha com nível, semana e a meta diária, que cada pessoa ajusta. */
function openProgress(stats, onGoal) {
  const m = openModal(`
    <div class="modal-head"><h2>Seu progresso</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
    <div class="modal-body">
      ${levelBar(stats)}
      <div class="mg-nums"><span><strong>${stats.today}</strong>hoje</span><span><strong>${stats.streak}</strong>${stats.streak === 1 ? "dia seguido" : "dias seguidos"}</span><span><strong>${Math.max(stats.best, stats.today)}</strong>recorde</span></div>
      <div id="mg-week">${weekBars(stats)}</div>
      <div class="access-row"><span class="grow"><strong>Meta do dia</strong><small>Quantas vagas você quer revisar por dia.</small></span>
        <span class="mg-stepper"><button type="button" class="icon-btn" data-goal="-5" aria-label="Diminuir a meta">−</button><output id="mg-goal">${stats.goal}</output><button type="button" class="icon-btn" data-goal="5" aria-label="Aumentar a meta">+</button></span></div>
      <p class="small muted" style="margin:14px 0 0">Publicar e arquivar contam igual: o que vale é a decisão certa. Dia sem vaga nova não quebra a sequência.</p>
    </div>`, { narrow: true });
  let timer;
  $$("[data-goal]", m.el).forEach((b) => (b.onclick = () => {
    const step = Number(b.dataset.goal);
    stats.goal = Math.max(5, Math.min(200, Math.round(stats.goal / 5) * 5 + step));
    $("#mg-goal", m.el).textContent = stats.goal;
    $("#mg-week", m.el).innerHTML = weekBars(stats);
    onGoal();
    clearTimeout(timer); // salva uma vez quando os toques param
    timer = setTimeout(() => api("/match/goal", { method: "PUT", body: { goal: stats.goal } }).catch((err) => toast(err.message, "error")), 500);
  }));
}

/** Na primeira vez pelo ícone da Tela de Início, oferece ligar os avisos. Uma vez só por aparelho. */
async function offerPush() {
  const KEY = "push-oferta";
  if (!isStandalone() || !pushTopics().length || localStorage.getItem(KEY)) return;
  const { status, asked } = await pushState();
  if (status !== "off" || asked || $("#modal-root").children.length) return;
  localStorage.setItem(KEY, "1");
  const m = openModal(`
    <div class="modal-body push-offer">${icon("bell")}<h2>Avisar quando chegar vaga nova?</h2>
      <p class="muted">Você recebe uma notificação neste aparelho${pushTopics().length > 1 ? ", e toda segunda um resumo dos seguidores" : ""}. Dá para desligar quando quiser.</p></div>
    <div class="modal-foot"><button class="btn secondary" data-close>Agora não</button><button class="btn" id="po-go">${icon("bell")}Ativar</button></div>`, { narrow: true });
  $("#po-go", m.el).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      await enablePush(api).finally(() => m.close());
      toast("Notificações ativadas neste aparelho.", "success");
    });
}

/** Match: uma vaga por vez. Arrastar para a esquerda arquiva; para a direita, aprova e publica. */
async function renderMatch(view) {
  const filter = libraryStates.mascote; // a mesma tag escolhida na lista de Vagas do Mascote
  const tally = { published: 0, archived: 0 };
  const undoStack = [];
  const cards = new Map(); // id da vaga → elemento
  const decided = new Set(); // revisadas nesta visita: uma resposta atrasada do servidor não as traz de volta
  const canPublish = can("publicar");
  let queue = [];
  let locked = false;
  let stats = null; // progresso da pessoa (sequência, meta e nível)

  view.innerHTML = `
    <div class="match">
      <div class="match-top">
        <div class="match-count" id="m-count" aria-live="polite"></div>
        <select id="m-tag" aria-label="Filtrar por tag" hidden></select>
        <button type="button" class="icon-btn" id="m-sound"></button>
        <a class="icon-btn" ${need("mascote.ver")} href="#/mascote" title="Ver a lista das vagas do Mascote" aria-label="Ver a lista das vagas do Mascote">${icon("list")}</a>
      </div>
      <button type="button" class="mg-strip" id="m-progress" hidden></button>
      <div class="match-deck" id="m-deck"><div class="muted">Carregando…</div></div>
      <div class="match-actions" id="m-actions" hidden>
        <button type="button" data-do="undo"><span class="round">${icon("undo")}</span>Desfazer</button>
        <button type="button" data-do="archive" class="no"><span class="round big">${icon("x")}</span>Arquivar</button>
        <button type="button" data-do="publish" class="yes" ${need("publicar")}><span class="round big">${icon("send")}</span>Publicar</button>
        <button type="button" data-do="later"><span class="round">${icon("skip")}</span>Depois</button>
      </div>
      <p class="match-keys small muted">Teclado: <kbd>←</kbd> arquivar <kbd>→</kbd> publicar <kbd>↓</kbd> depois <kbd>Z</kbd> desfazer</p>
    </div>`;
  const root = $(".match", view);
  const deck = $("#m-deck", view);
  const button = (name) => $(`[data-do="${name}"]`, view);
  root.addEventListener("pointerup", unlockSound); // o som só é liberado depois de um toque
  const syncSound = () => {
    const label = isMuted() ? "Ligar os sons" : "Desligar os sons";
    Object.assign($("#m-sound", view), { innerHTML: icon(isMuted() ? "mute" : "sound"), title: label, ariaLabel: label });
  };
  syncSound();
  $("#m-sound", view).onclick = () => {
    setMuted(!isMuted());
    unlockSound();
    syncSound();
    play("publish");
  };

  const fetchQueue = () =>
    api(`/jobs?${new URLSearchParams({ status: "review", kind: "job", origin: "mascote", sort: "created", ...(filter.tag ? { tag: filter.tag } : {}) })}`);

  async function loadTags() {
    const { tags, untagged } = await api("/jobs/tag-counts?status=review&kind=job&origin=mascote");
    const select = $("#m-tag", view);
    if (!select) return;
    const options = tags.filter((t) => t.n || String(t.id) === filter.tag);
    if (filter.tag && filter.tag !== "none" && !options.some((t) => String(t.id) === filter.tag)) filter.tag = "";
    select.innerHTML = `<option value="">Todas as tags</option>${options.map((t) => `<option value="${t.id}">${esc(t.name)} (${t.n})</option>`).join("")}${untagged ? `<option value="none">Sem tag (${untagged})</option>` : ""}`;
    select.value = filter.tag;
    select.hidden = !options.length;
  }

  // -------------------------------------------------- progresso e efeitos
  async function loadStats() {
    stats = await api(`/match/stats?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || "")}`).catch(() => stats);
    syncStats();
  }
  function syncStats() {
    const strip = $("#m-progress", view);
    if (!stats || !strip) return;
    const pct = Math.min(100, (stats.today / stats.goal) * 100);
    const hit = stats.today >= stats.goal;
    strip.hidden = false;
    strip.setAttribute("aria-label", `Seu progresso: ${stats.today} de ${stats.goal} hoje, ${plural(stats.streak, "dia seguido", "dias seguidos")}, nível ${levelOf(stats).name}`);
    if (!strip.firstElementChild) strip.innerHTML = `<span class="mg-flame">${icon("flame")}<b></b></span><span class="mg-goal"><span class="mg-bar"><i></i></span></span><span class="mg-today"></span><span class="mg-level"></span>`;
    $(".mg-flame", strip).classList.toggle("lit", stats.today > 0);
    $(".mg-flame b", strip).textContent = stats.streak;
    $(".mg-bar i", strip).style.width = `${pct}%`;
    strip.classList.toggle("hit", hit);
    $(".mg-today", strip).textContent = `${stats.today}/${stats.goal} hoje`;
    $(".mg-level", strip).textContent = levelOf(stats).name;
  }
  $("#m-progress", view).onclick = () => stats && openProgress(stats, syncStats);
  const bump = (el) => {
    if (!el) return;
    el.classList.remove("bump");
    void el.offsetWidth; // reinicia a animação
    el.classList.add("bump");
  };
  function float(html, className) {
    const el = document.createElement("div");
    el.className = className;
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = html;
    $(`.${className.split(" ")[0]}`, root)?.remove();
    root.appendChild(el);
    el.addEventListener("animationend", () => el.remove());
  }
  function count(by) {
    if (!stats) return;
    const before = stats.today;
    stats.today = Math.max(0, stats.today + by);
    stats.total = Math.max(0, stats.total + by);
    stats.week.at(-1).n = stats.today;
    if (!before !== !stats.today) stats.streak += by; // o dia entra na sequência com a primeira vaga
    syncStats();
  }
  /** Conquista desta decisão, a mais importante primeiro. Cada uma aparece uma vez por dia. */
  function milestone(levelBefore) {
    const day = stats?.week.at(-1).day;
    const found = [
      stats && levelOf(stats).name !== levelBefore && [`nivel ${levelOf(stats).name}`, "shield", "Novo nível", levelOf(stats).name],
      stats && stats.today === stats.goal && [`meta ${stats.goal}`, "checkCircle", "Meta do dia batida!", `${stats.goal} vagas revisadas hoje`],
      stats && stats.best >= 5 && stats.today === stats.best + 1 && ["recorde", "sparkles", "Novo recorde!", `${stats.today} vagas em um dia`],
      stats && stats.today === 1 && stats.streak > 1 && ["dias", "flame", `${stats.streak} dias seguidos`, "Sequência mantida"],
      matchRun.combo % 10 === 0 && [`combo ${matchRun.combo}`, "flame", `${matchRun.combo} em sequência!`, "Ritmo excelente"],
    ].find((x) => x && !matchRun.seen.has(`${day} ${x[0]}`));
    if (found) matchRun.seen.add(`${day} ${found[0]}`);
    return found;
  }
  function reward(action) {
    const now = Date.now();
    matchRun.combo = now - matchRun.at < COMBO_MS ? matchRun.combo + 1 : 1;
    matchRun.at = now;
    const { combo } = matchRun;
    const levelBefore = stats && levelOf(stats).name;
    count(1);
    bump($(".mg-today", root));
    if (stats?.today === 1) bump($(".mg-flame", root));
    const phrase = combo % 5 === 0 || Math.random() < 0.4 ? `<small>${pick(PRAISE[action])}</small>` : "";
    float(`<b>+1</b>${combo > 2 ? `<span>${combo} em sequência</span>` : ""}${phrase}`, `m-pop ${action}`);
    const from = button(action);
    burst($(".round", from), action === "publish" ? { count: 34 + Math.min(40, combo * 4), power: 640 } : { count: 10, power: 300, colors: ["#a8a29e", "#d6d1cd", "#f97316"] });
    const big = milestone(levelBefore);
    if (big) {
      const [, ico, title, text] = big;
      float(`${icon(ico)}<span><strong>${esc(title)}</strong>${esc(text)}</span>`, "m-banner");
      celebrate();
      play("milestone");
      buzz([20, 40, 20, 40, 60]);
    } else {
      play(action, combo);
      buzz(action === "publish" ? [12, 30, 18] : 12);
    }
  }
  function unreward() {
    matchRun.combo = Math.max(0, matchRun.combo - 1);
    count(-1);
  }

  // -------------------------------------------------- pilha de cartões
  function draw(job) {
    const el = document.createElement("article");
    el.className = "m-card";
    el.dataset.id = job.id;
    fill(el, job);
    bindDrag(el);
    cards.set(job.id, el);
    return el;
  }
  function fill(el, job) {
    const face = el.dataset.face && job.image ? el.dataset.face : job.image ? "image" : "text";
    el.innerHTML = matchCard(job);
    setFace(el, face);
    $$("[data-face]", el).forEach((b) => (b.onclick = () => setFace(el, b.dataset.face)));
  }
  function setFace(el, face) {
    el.dataset.face = face;
    $$(".m-switch [data-face]", el).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.face === face)));
  }
  /** Mostra as três primeiras vagas da fila. from: lado de onde o cartão da frente volta (-1 ou 1). */
  function layout(from = 0) {
    const visible = queue.slice(0, 3);
    for (const [id, el] of cards) {
      if (!visible.some((j) => j.id === id)) {
        el.remove();
        cards.delete(id);
      }
    }
    if (!queue.length) return finished();
    $(".m-done", deck)?.remove();
    visible.forEach((job, i) => {
      const fresh = !cards.has(job.id);
      const el = cards.get(job.id) || draw(job);
      if (fresh) {
        if (i === 0 && from) el.style.transform = offstage(from);
        deck.appendChild(el);
        if (i === 0 && from) void el.offsetWidth; // aplica a posição inicial antes de animar a volta
      }
      el.style.transform = "";
      el.style.setProperty("--i", i);
      el.style.zIndex = 3 - i;
      el.inert = i > 0;
    });
    sync();
    pollTexts();
  }
  function sync() {
    const total = $("#m-count", view);
    const changed = total.dataset.n && total.dataset.n !== String(queue.length);
    total.dataset.n = queue.length;
    total.innerHTML = queue.length ? `<strong>${queue.length}</strong> para revisar` : "";
    if (changed) bump($("strong", total));
    $("#m-actions", view).hidden = !queue.length && !undoStack.length;
    $("#m-actions", view).classList.toggle("solo", !queue.length);
    button("undo").disabled = !undoStack.length;
    button("undo").title = undoStack.length ? `Trazer de volta: ${undoStack.at(-1).job.title}` : "";
    button("later").disabled = queue.length < 2;
    for (const name of ["archive", "publish"]) button(name).disabled = !queue.length;
  }
  function finished() {
    const done = [
      tally.published ? `<span><strong>${tally.published}</strong> publicada${tally.published > 1 ? "s" : ""} ou agendada${tally.published > 1 ? "s" : ""}</span>` : "",
      tally.archived ? `<span><strong>${tally.archived}</strong> arquivada${tally.archived > 1 ? "s" : ""}</span>` : "",
    ].join("");
    const worked = tally.published + tally.archived > 0;
    const title = filter.tag ? "Nada para revisar nesta tag" : worked ? pick(["Fila zerada!", "Tudo revisado!", "Missão cumprida!"]) : "Tudo revisado";
    deck.innerHTML = `<div class="m-done ${worked ? "party" : ""}"><span class="m-done-ico">${icon("checkCircle")}</span><h2>${title}</h2>
      ${done ? `<div class="m-tally">${done}</div>` : `<p class="muted">Quando o Mascote captar vagas novas, elas aparecem aqui.</p>`}
      ${stats?.total ? `<div class="m-done-stats">${weekBars(stats)}${levelBar(stats)}</div>` : ""}
      <div class="row">${filter.tag ? `<button type="button" class="btn" id="m-all">Ver todas as tags</button>` : `<a class="btn secondary" ${need("envios.ver")} href="#/agendamentos">${icon("clock")}Ver agendamentos</a>`}
        <a class="btn secondary hidden" id="m-notify" href="#/conta">${icon("bell")}Avisar quando chegar vaga</a></div></div>`;
    pushState().then(({ status }) => status !== "on" && status !== "unsupported" && $("#m-notify", deck)?.classList.remove("hidden")).catch(() => {});
    if (worked && !filter.tag) {
      countUp($$(".m-tally strong", deck));
      celebrate(200);
      play("finish");
      buzz([20, 50, 20, 50, 90]);
    }
    $("#m-all", deck)?.addEventListener("click", () => {
      filter.tag = "";
      $("#m-tag", view).value = "";
      reload();
    });
    sync();
  }

  function countUp(items) {
    if (reducedMotion()) return;
    items.forEach((el) => {
      const end = Number(el.textContent);
      const start = performance.now();
      (function tick(now) {
        const t = Math.min(1, (now - start) / 700);
        el.textContent = Math.round(end * (1 - (1 - t) ** 3));
        if (t < 1) requestAnimationFrame(tick);
      })(start);
    });
  }

  // -------------------------------------------------- arrastar
  const offstage = (dir) => `translate3d(${dir * (window.innerWidth / 2 + 420)}px, 0, 0) rotate(${dir * 16}deg)`;
  function bindDrag(el) {
    let start = null;
    const threshold = () => Math.min(110, el.clientWidth * 0.3);
    // O cartão e os botões reagem juntos ao quanto ele foi puxado (-1 a 1)
    const pull = (value) => [el, root].forEach((x) => x.style.setProperty("--pull", canPublish ? value : Math.min(0, value)));
    const drop = () => {
      el.classList.remove("dragging", "armed");
      root.style.setProperty("--pull", 0);
    };
    const reset = () => {
      start = null;
      drop();
      el.style.transform = "";
      pull(0);
    };
    el.addEventListener("pointerdown", (e) => {
      if (locked || e.button || !e.isPrimary || e.target.closest("a, button")) return;
      start = { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false };
    });
    el.addEventListener("pointermove", (e) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!start.moved) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return; // toque ou rolagem do texto
        start.moved = true;
        el.setPointerCapture(e.pointerId);
        el.classList.add("dragging");
      }
      el.style.transform = `translate3d(${dx}px, ${dy * 0.15}px, 0) rotate(${dx / 22}deg)`;
      pull(Math.max(-1, Math.min(1, dx / 100)));
      const armed = Math.abs(dx) > threshold() && (dx < 0 || canPublish);
      if (armed && !el.classList.contains("armed")) buzz(8);
      el.classList.toggle("armed", armed); // soltar aqui já decide
    });
    el.addEventListener("pointerup", (e) => {
      if (!start) return;
      const { moved, x, t } = start;
      const dx = e.clientX - x;
      const fast = Math.abs(dx) > 40 && Math.abs(dx) / (e.timeStamp - t || 1) > 0.6;
      const far = Math.abs(dx) > threshold();
      if (moved && (fast || far) && (dx < 0 || canPublish)) {
        start = null;
        drop();
        return decide(dx < 0 ? "archive" : "publish");
      }
      reset();
      // Toque na arte alterna entre a imagem e o texto
      if (!moved && e.target.closest(".m-pic")) setFace(el, "text");
    });
    el.addEventListener("pointercancel", reset);
  }
  function leave(job, dir) {
    const el = cards.get(job.id);
    if (!el) return Promise.resolve();
    el.style.setProperty("--pull", dir);
    el.style.transform = offstage(dir);
    return new Promise((done) => setTimeout(done, 220));
  }

  // -------------------------------------------------- decisões
  async function decide(action) {
    if (locked || (action !== "undo" && !queue.length) || (action === "publish" && !canPublish)) return;
    unlockSound();
    locked = true;
    try {
      if (action === "undo") return await undo();
      const job = queue[0];
      if (action === "later") {
        if (queue.length < 2) return;
        cards.get(job.id)?.remove();
        cards.delete(job.id);
        queue.push(queue.shift());
        undoStack.push({ type: "later", job });
        play("later");
        return layout();
      }
      if (action === "publish") {
        await leave(job, 1);
        openMatchPublish(job, {
          onDone: () => {
            tally.published += 1;
            decided.add(job.id);
            remove(job);
            reward("publish");
            layout();
            refreshReviewBadge();
          },
          onGone: () => {
            decided.add(job.id);
            remove(job);
            layout();
            refreshReviewBadge();
          },
          onCancel: () => {
            if (!root.isConnected) return;
            cards.get(job.id)?.remove();
            cards.delete(job.id);
            layout(1);
          },
        });
        return;
      }
      // Arquivar: a próxima vaga já aparece; se o servidor recusar, o cartão volta
      await leave(job, -1);
      remove(job);
      const entry = { type: "archive", job };
      undoStack.push(entry);
      decided.add(job.id);
      tally.archived += 1;
      reward("archive");
      layout();
      entry.sent = api(`/jobs/${job.id}/status`, { method: "POST", body: { status: "archived", via: "match" } })
        .then(() => refreshReviewBadge())
        .catch((err) => {
          toast(err.message, "error");
          const at = undoStack.indexOf(entry);
          if (at < 0 || !root.isConnected) return;
          undoStack.splice(at, 1);
          tally.archived -= 1;
          unreward();
          if (!err.data?.reviewed) {
            decided.delete(job.id);
            queue.unshift(job);
          }
          layout(-1);
        });
    } finally {
      locked = false;
    }
  }
  function remove(job) {
    queue = queue.filter((j) => j.id !== job.id);
  }
  async function undo() {
    const last = undoStack.pop();
    if (!last) return;
    if (last.type === "archive") {
      try {
        await last.sent; // o arquivamento pode ainda estar a caminho
        await api(`/jobs/${last.job.id}/status`, { method: "POST", body: { status: "review" } });
      } catch (err) {
        undoStack.push(last);
        return toast(err.message, "error");
      }
      tally.archived -= 1;
      decided.delete(last.job.id);
      unreward();
      refreshReviewBadge();
    }
    play("undo");
    remove(last.job);
    queue.unshift(last.job);
    layout(last.type === "archive" ? -1 : 0);
  }
  $$("[data-do]", view).forEach((b) => (b.onclick = () => decide(b.dataset.do)));
  const onKey = (e) => {
    if (!root.isConnected) return document.removeEventListener("keydown", onKey);
    if ($("#modal-root").children.length || e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, select, textarea")) return;
    const action = { ArrowLeft: "archive", ArrowRight: "publish", ArrowDown: "later", z: "undo", Z: "undo" }[e.key];
    if (!action || e.repeat) return;
    e.preventDefault();
    decide(action);
  };
  document.addEventListener("keydown", onKey);

  // -------------------------------------------------- texto da IA chegando e recarga
  let timer;
  function pollTexts() {
    clearTimeout(timer);
    const waiting = queue.slice(0, 3).filter((j) => j.ai_text === "pending");
    if (!waiting.length) return;
    timer = setTimeout(async () => {
      if (!root.isConnected) return;
      const fresh = await Promise.all(waiting.map((j) => api(`/jobs/${j.id}`).catch(() => null)));
      for (const job of fresh) {
        const old = job && queue.find((j) => j.id === job.id);
        if (!old || job.ai_text === "pending") continue;
        Object.assign(old, job);
        const el = cards.get(job.id);
        if (el && !el.classList.contains("dragging")) fill(el, old);
      }
      pollTexts();
    }, 3000);
  }
  /** Vagas que chegaram ou que outra pessoa revisou, sem mexer no cartão que está na tela. */
  async function refresh() {
    const busy = () => !root.isConnected || locked || $("#modal-root").children.length || $(".dragging", deck);
    if (busy()) return;
    const jobs = (await fetchQueue()).filter((j) => !decided.has(j.id));
    if (busy()) return;
    const ids = new Set(jobs.map((j) => j.id));
    const known = new Set(queue.map((j) => j.id));
    const fresh = jobs.filter((j) => !known.has(j.id) && !decided.has(j.id));
    if (!fresh.length && queue.every((j) => ids.has(j.id))) return;
    queue = [...queue.filter((j) => ids.has(j.id)), ...fresh];
    layout();
    loadTags().catch(() => {});
  }
  async function reload() {
    const [found] = await Promise.all([fetchQueue(), loadTags()]);
    if (!root.isConnected) return;
    const jobs = found.filter((j) => !decided.has(j.id));
    // Mantém a ordem atual e acrescenta no fim o que chegou depois
    const byId = new Map(jobs.map((j) => [j.id, j]));
    const kept = queue.filter((j) => byId.has(j.id)).map((j) => byId.get(j.id));
    const known = new Set(kept.map((j) => j.id));
    queue = [...kept, ...jobs.filter((j) => !known.has(j.id))];
    for (const el of cards.values()) el.remove();
    cards.clear();
    deck.innerHTML = "";
    layout();
  }
  view._reload = () => reload().catch((err) => toast(err.message, "error"));
  view._refresh = () => refresh().catch(() => {});
  const poll = setInterval(() => {
    if (!root.isConnected) clearInterval(poll);
    else if (!document.hidden) view._refresh();
  }, 60_000);
  await Promise.all([loadTags(), loadStats()]);
  $("#m-tag", view).onchange = (e) => {
    filter.tag = e.target.value;
    queue = [];
    view._reload();
  };
  await reload();
  offerPush().catch(() => {});
}

/** Horários rápidos do Match: agora, em 1 hora e os quatro próximos horários fixos. date: null = agora. */
function whenPresets() {
  const slot = (days, hour) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  const time = (d) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const day = (d) => d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
  const inOneHour = new Date(Date.now() + 3600_000);
  const today = [12, 18, 20].map((h) => slot(0, h)).filter((d) => d - Date.now() > 90 * 60_000);
  const tomorrow = [8, 12, 18, 20].map((h) => slot(1, h));
  const option = (name) => (d) => ({ id: `${name}-${d.getHours()}`, label: `${name === "today" ? "Hoje" : "Amanhã"}, ${time(d)}`, sub: day(d), date: d });
  return [
    { id: "now", label: "Agora", sub: "Envia em seguida", date: null },
    { id: "hour", label: "Em 1 hora", sub: `às ${time(inOneHour)}`, date: inOneHour },
    ...[...today.map(option("today")), ...tomorrow.map(option("tomorrow"))].slice(0, 4),
  ];
}

/** Aprovar e publicar no Match: texto e dados são opcionais; quando e onde são obrigatórios. */
function openMatchPublish(job, { onDone, onCancel, onGone }) {
  const original = {
    title: job.title,
    company: job.company || "",
    location: job.location || "",
    tags: (job.job_tags || []).map((t) => t.name).join(", "),
    text: job.text,
    image: job.image,
  };
  const draft = { ...original };
  const presets = whenPresets();
  const chosen = { when: null, groups: new Set(), ig: new Set() };
  let dest = null;
  let touched = false; // depois que a pessoa mexe nos destinos, mudar as tags não os remarca
  let waitText = job.ai_text === "pending";

  const m = openModal(`
    <div class="modal-head">
      <div class="mp-title"><span class="mp-thumb" id="mp-thumb"></span><div><h2>Aprovar e publicar</h2><span class="small muted" id="mp-name"></span></div></div>
      <button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button>
    </div>
    <div class="modal-body">
      <details class="mp-edit" id="mp-edit">
        <summary><span class="mp-sum"><strong>${icon("edit")}Editar texto e dados</strong><span class="small muted">Opcional</span></span><span class="mp-excerpt" id="mp-excerpt"></span></summary>
        <div class="mp-fields">
          <div class="field"><div class="row"><label for="mp-text">Texto da publicação</label><span class="spacer"></span><span class="small muted" id="mp-chars"></span></div>
            <textarea id="mp-text" rows="10"></textarea>
            <div class="row mp-tools"><button type="button" class="btn ai sm" ${need("ia")} id="mp-ai">${icon("sparkles")}Refazer com IA</button>
              <button type="button" class="btn ghost sm" id="mp-original">${icon("undo")}Texto original</button></div></div>
          <div class="field"><label for="mp-job">Título / cargo</label><input id="mp-job" type="text" value="${esc(draft.title)}"></div>
          <div class="grid-2">
            <div class="field"><label for="mp-company">Empresa</label><input id="mp-company" type="text" value="${esc(draft.company)}"></div>
            <div class="field"><label for="mp-location">Local</label><input id="mp-location" type="text" value="${esc(draft.location)}"></div>
          </div>
          <div class="field"><label for="mp-tags">Tags</label><input id="mp-tags" type="text" value="${esc(draft.tags)}" placeholder="Ex.: Dourados/MS">
            <span class="hint">Separe por vírgula. Mudar a tag atualiza os destinos marcados.</span></div>
          <div class="label" style="margin-bottom:6px">Imagem</div>
          <div class="row mp-image"><input type="file" id="mp-file" accept="image/*" hidden>
            <button type="button" class="btn secondary sm" data-upload>${icon("upload")}<span id="mp-pick"></span></button>
            <button type="button" class="btn secondary sm" ${need("ia")} data-art>${icon("sparkles")}Gerar arte com IA</button></div>
          <button type="button" class="link-btn" id="mp-full">Abrir o editor completo</button>
        </div>
      </details>
      <div id="mp-notice"></div>

      <section class="mp-block">
        <h3>${icon("clock")}Quando publicar</h3>
        <div class="mp-when">
          ${presets.map((p) => `<label><input type="radio" name="mp-when" value="${p.id}"><span><strong>${p.label}</strong><small>${p.sub}</small></span></label>`).join("")}
          <label class="wide"><input type="radio" name="mp-when" value="custom"><span><strong>Escolher data e hora</strong></span></label>
        </div>
        <input type="datetime-local" id="mp-date" class="hidden" aria-label="Data e hora" value="${toLocalInput(presets[1].date)}" min="${toLocalInput(new Date())}">
      </section>

      <section class="mp-block">
        <h3>${icon("send")}Onde publicar</h3>
        <div id="mp-dest"><div class="small muted">Carregando destinos…</div></div>
      </section>
    </div>
    <div class="modal-foot"><button class="btn block" id="mp-go" disabled></button></div>`,
    { className: "sheet", onClose: onCancel }
  );
  const f = (s) => $(s, m.el);
  f("#mp-text").value = draft.text;

  // -------------------------------------------------- texto, dados e imagem (opcional)
  function syncContent() {
    f("#mp-name").textContent = draft.title;
    f("#mp-thumb").innerHTML = draft.image ? `<img src="${imgUrl(draft.image)}" alt="">` : icon("library");
    f("#mp-excerpt").innerHTML = waitText
      ? `<span class="spin"></span> A IA está escrevendo o texto…`
      : esc(waToPlain(draft.text).replace(/\s+/g, " ").slice(0, 170)) || "Sem texto";
    f("#mp-chars").textContent = `${draft.text.length} caracteres`;
    f("#mp-pick").textContent = draft.image ? "Trocar imagem" : "Enviar imagem";
    f("#mp-original").hidden = !job.source_caption || draft.text === job.source_caption;
    f("#mp-notice").innerHTML = waitText
      ? `<div class="mp-note">A IA ainda está escrevendo o texto desta vaga. <button type="button" class="link-btn" id="mp-skip">Usar o texto original</button></div>`
      : job.ai_text === "failed" && draft.text === job.source_caption
      ? `<div class="mp-note warn">A IA não conseguiu escrever o texto (${esc(job.ai_text_error || "erro")}). Está indo o texto original.</div>`
      : "";
    f("#mp-skip")?.addEventListener("click", () => {
      waitText = false;
      syncContent();
      syncButton();
    });
  }
  function setText(value) {
    waitText = false;
    draft.text = value;
    f("#mp-text").value = value;
    syncContent();
    syncButton();
  }
  f("#mp-text").oninput = (e) => {
    waitText = false;
    draft.text = e.target.value;
    syncContent();
    syncButton();
  };
  for (const [id, key] of [["#mp-job", "title"], ["#mp-company", "company"], ["#mp-location", "location"]]) {
    f(id).oninput = (e) => {
      draft[key] = e.target.value;
      if (key === "title") f("#mp-name").textContent = draft.title;
      syncButton();
    };
  }
  f("#mp-tags").onchange = (e) => {
    draft.tags = e.target.value;
    loadDestinations();
  };
  f("#mp-original").onclick = () => setText(job.source_caption);
  f("#mp-ai").onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const r = await api("/ai/text", { method: "POST", body: { image: draft.image, text: draft.text, kind: "job" } });
      setText(r.text);
    }, "Escrevendo…");
  function setImage(name) {
    draft.image = name;
    syncContent();
    drawDestinations();
  }
  f("#mp-file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const form = new FormData();
    form.append("image", file);
    const r = await withBusy(f("[data-upload]"), () => api("/uploads", { method: "POST", form }), "Enviando…");
    if (r) setImage(r.image);
  };
  m.el.addEventListener("click", async (e) => {
    if (e.target.closest("[data-upload]")) return f("#mp-file").click();
    const art = e.target.closest("[data-art]");
    if (!art) return;
    if (draft.image && !(await confirmDialog({ title: "Substituir imagem?", message: "A imagem atual será trocada por uma arte gerada com IA.", confirm: "Gerar arte" }))) return;
    const r = await withBusy(art, () => api("/ai/image", { method: "POST", body: { text: draft.text, kind: "job" } }), "Criando a arte…");
    if (r?.image && m.el.isConnected) {
      setImage(r.image);
      toast("Arte criada. Confira antes de publicar.", "success");
    }
  });
  f("#mp-full").onclick = () => {
    m.close();
    openJobEditor(job.id);
  };

  // -------------------------------------------------- destinos
  async function loadDestinations() {
    try {
      dest = await api(`/jobs/${job.id}/destinations?${new URLSearchParams({ tags: draft.tags })}`);
    } catch (err) {
      f("#mp-dest").innerHTML = `<div class="mp-note warn">${esc(err.message)}</div>`;
      return;
    }
    if (!touched) {
      chosen.groups = new Set(dest.groups.filter((g) => g.selected).map((g) => g.jid));
      chosen.ig = new Set(dest.accounts.filter((a) => a.selected).flatMap((a) => a.formats.map((x) => `${a.id}:${x}`)));
    }
    drawDestinations();
  }
  const why = (d, all) =>
    d.matched ? `<span class="mp-why on">${icon("tag")}${esc(d.matched)}</span>`
    : d.tags.length ? `<span class="mp-why">${icon("tag")}${esc(d.tags.join(", "))}</span>`
    : all ? `<span class="mp-why">Todas as vagas</span>` : "";
  function drawDestinations() {
    if (!dest) return;
    const tags = draft.tags.split(",").map((t) => t.trim()).filter(Boolean);
    const synced = [...dest.groups, ...dest.accounts].some((d) => d.matched);
    const hint = synced
      ? `Já marcado o que combina com a tag <strong>${esc(tags.join(", "))}</strong>.`
      : tags.length
      ? `Nenhum destino usa a tag <strong>${esc(tags.join(", "))}</strong>. Escolha onde publicar.`
      : "Esta vaga não tem tag. Escolha onde publicar.";
    f("#mp-dest").innerHTML = `
      <p class="small muted" style="margin:0 0 10px">${hint}</p>
      ${dest.groups.length
        ? `<div class="mp-list">${dest.groups.map((g) => `
            <label class="mp-row"><input type="checkbox" data-group="${esc(g.jid)}" ${chosen.groups.has(g.jid) ? "checked" : ""}>
              <span class="mp-ico zap">${icon("groups")}</span><span class="mp-name"><strong>${esc(g.name)}</strong>${why(g, false)}</span><span class="mp-check">${icon("check")}</span></label>`).join("")}</div>
          <p class="small muted" ${need("grupos.editar")} style="margin:8px 0 12px">Falta algum grupo? Ligue <strong>Vagas</strong> nele em <a href="#/grupos">Grupos do WhatsApp</a>.</p>`
        : `<div class="mp-note warn">Nenhum grupo do WhatsApp ativo para vagas. <a href="#/grupos">Ativar grupos</a></div>`}
      ${!dest.accounts.length ? "" : !draft.image
        ? `<div class="mp-note">O Instagram exige imagem. <span class="row"><button type="button" class="btn secondary sm" data-upload>${icon("upload")}Enviar imagem</button><button type="button" class="btn secondary sm" ${need("ia")} data-art>${icon("sparkles")}Gerar arte com IA</button></span></div>`
        : `<div class="mp-list">${dest.accounts.map((a) => `
            <div class="mp-row ig"><span class="mp-ico insta">${icon("instagram")}</span><span class="mp-name"><strong>@${esc(a.username)}</strong>${why(a, a.selected)}</span>
              <span class="chips">${Object.entries(IG_FORMATS).map(([x, l]) => `<label class="chip"><input type="checkbox" data-ig="${esc(a.id)}:${x}" ${chosen.ig.has(`${a.id}:${x}`) ? "checked" : ""}><span>${l}</span></label>`).join("")}</span></div>`).join("")}</div>`}
      ${dest.accounts.some((a) => a.auto) ? `<p class="small muted" style="margin:8px 0 0">A vaga vai só para o que estiver marcado aqui: a automação do Instagram não a publica de novo.</p>` : ""}`;
    $$("[data-group]", m.el).forEach((c) => (c.onchange = () => toggle(chosen.groups, c.dataset.group, c.checked)));
    $$("[data-ig]", m.el).forEach((c) => (c.onchange = () => toggle(chosen.ig, c.dataset.ig, c.checked)));
    syncButton();
  }
  function toggle(set, key, on) {
    touched = true;
    if (on) set.add(key);
    else set.delete(key);
    syncButton();
  }

  // -------------------------------------------------- quando e confirmação
  $$("[name=mp-when]", m.el).forEach((r) => (r.onchange = () => {
    chosen.when = r.value;
    f("#mp-date").classList.toggle("hidden", r.value !== "custom");
    syncButton();
  }));
  f("#mp-date").oninput = syncButton;
  function whenDate() {
    if (chosen.when === "custom") return new Date(f("#mp-date").value);
    if (chosen.when === "hour") return new Date(Date.now() + 3600_000);
    return presets.find((p) => p.id === chosen.when)?.date ?? null;
  }
  function targets() {
    return { groups: [...chosen.groups], ig: draft.image ? [...chosen.ig] : [] };
  }
  function syncButton() {
    const { groups, ig } = targets();
    const n = groups.length + ig.length;
    const date = whenDate();
    const missing = !draft.title.trim() ? "Informe o título da vaga"
      : !draft.text.trim() && !draft.image ? "Escreva o texto ou envie uma imagem"
      : waitText ? "Aguardando o texto da IA…"
      : !chosen.when ? "Escolha quando publicar"
      : date && Number.isNaN(date.getTime()) ? "Escolha a data e a hora"
      : !n ? "Escolha onde publicar" : "";
    const go = f("#mp-go");
    const where = `${n} destino${n === 1 ? "" : "s"}`;
    const day = date && !missing ? date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
    go.disabled = Boolean(missing);
    go.innerHTML = missing ? esc(missing) : date ? `${icon("calendar")}Agendar em ${where} · ${day}` : `${icon("send")}Publicar agora em ${where}`;
  }
  // Outra pessoa decidiu esta vaga enquanto a folha estava aberta: ela sai da fila
  const gone = (err) => {
    if (err.data?.reviewed) {
      m.close(true);
      onGone();
    }
    throw err;
  };
  f("#mp-go").onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const { groups, ig } = targets();
      const date = whenDate();
      // As edições são salvas primeiro; a aprovação acontece junto com a publicação, então um erro não deixa a vaga pela metade.
      if (Object.keys(original).some((k) => draft[k] !== original[k])) {
        await api(`/jobs/${job.id}`, { method: "PUT", body: { ...draft, status: "review", via: "match" } }).catch(gone);
        Object.assign(original, draft);
      }
      await api("/posts", {
        method: "POST",
        body: {
          job_id: job.id,
          approve: true,
          text: draft.text, // exatamente o que está na tela, mesmo que a IA termine nesse meio-tempo
          group_jids: groups,
          instagram: ig.map((key) => ({ account_id: key.slice(0, key.lastIndexOf(":")), format: key.slice(key.lastIndexOf(":") + 1) })),
          scheduled_at: date ? date.toISOString() : null,
        },
      }).catch(gone);
      m.close(true);
      toast(date ? `Agendada para ${fmtDate(date)}.` : "Publicando. Acompanhe no histórico.", "success");
      onDone();
    }, "Publicando…");

  // Texto ainda na fila da IA: preenche quando chegar, se ninguém tiver editado
  (async function waitForText() {
    while (waitText && m.el.isConnected) {
      await new Promise((r) => setTimeout(r, 2500));
      const fresh = await api(`/jobs/${job.id}`).catch(() => null);
      if (!fresh || !waitText || fresh.ai_text === "pending") continue;
      Object.assign(job, { text: fresh.text, company: fresh.company, location: fresh.location, ai_text: fresh.ai_text, ai_text_error: fresh.ai_text_error });
      for (const [id, key] of [["#mp-company", "company"], ["#mp-location", "location"]]) {
        if (draft[key] !== original[key]) continue;
        draft[key] = original[key] = fresh[key] || "";
        f(id).value = draft[key];
      }
      original.text = fresh.text;
      setText(fresh.text);
    }
  })();

  syncContent();
  syncButton();
  loadDestinations();
}

// ------------------------------------------------------------------ publicar / editar agendamento
const IG_FORMATS = { feed: "Feed", story: "Story", reel: "Reels" };

/** Remove a formatação do WhatsApp para a legenda do Instagram (igual ao servidor). */
function waToPlain(text) {
  const end = "(?=[\\s).,!?:;]|$)";
  return String(text || "")
    .replace(/```([\s\S]+?)```/g, "$1")
    .replace(new RegExp(`(^|[\\s(])\\*(?!\\s)([^*\\n]+?)\\*${end}`, "gm"), "$1$2")
    .replace(new RegExp(`(^|[\\s(])_(?!\\s)([^_\\n]+?)_${end}`, "gm"), "$1$2")
    .replace(new RegExp(`(^|[\\s(])~(?!\\s)([^~\\n]+?)~${end}`, "gm"), "$1$2");
}

/** Etiquetas de uso do grupo (vagas e/ou achadinhos). */
const groupTags = (g) =>
  `${g.enabled ? '<span class="gtag">Vagas</span>' : ""}${g.offers_enabled ? '<span class="gtag offer">Achadinhos</span>' : ""}`;

async function openPublish({ jobId, post }) {
  let job, groups, settings, accounts, dest;
  try {
    [job, groups, settings, accounts, dest] = await Promise.all([
      jobId ? api(`/jobs/${jobId}`) : Promise.resolve(null),
      api("/groups"),
      loadSettings(),
      api("/instagram/accounts").catch(() => []),
      jobId ? api(`/jobs/${jobId}/destinations`).catch(() => null) : Promise.resolve(null),
    ]);
  } catch (err) {
    return toast(err.message, "error");
  }
  if (job && job.status === "review" && job.kind !== "offer") {
    toast("Esta vaga veio do Instagram e ainda não foi revisada. Revise e aprove antes de publicar.", "error");
    return openJobEditor(job.id);
  }
  const editing = Boolean(post);
  const contentKind = editing ? post.kind : job.kind;
  const isPost = contentKind === "post";
  const isOffer = contentKind === "offer";
  const waTargets = editing ? post.targets.filter((t) => t.channel !== "instagram") : [];
  const igTargets = editing ? post.targets.filter((t) => t.channel === "instagram") : [];
  // Achadinhos vêm com os grupos de achadinhos marcados; posts, com os grupos de vagas; vagas, só com os que
  // têm uma tag dela (sem isso, tudo desmarcado).
  const byTag = contentKind === "job" ? new Set((dest?.groups || []).filter((g) => g.selected).map((g) => g.jid)) : null;
  const forKind = (g) => (byTag ? byTag.has(g.jid) : Boolean(isOffer ? g.offers_enabled : g.enabled));
  const selected = new Set(editing ? waTargets.map((t) => t.group_jid) : groups.filter(forKind).map((g) => g.jid));
  // No modo de edição, mostra também grupos já escolhidos que foram desativados depois.
  const choices = groups
    .filter((g) => g.enabled || g.offers_enabled || selected.has(g.jid))
    .sort((a, b) => selected.has(b.jid) - selected.has(a.jid)); // os já marcados ficam à vista
  const igSelected = new Set(igTargets.map((t) => `${t.ig_account_id}:${t.ig_format}`));
  const igChoices = accounts.filter((a) => a.enabled || igTargets.some((t) => t.ig_account_id === a.id));
  const draft = {
    text: editing ? post.text : job.text,
    image: editing ? post.image : job.image,
    sendImage: editing ? Boolean(post.send_image) : Boolean(job.image),
    igCaption: editing ? post.ig_caption || "" : "",
  };
  const title = editing ? post.job_title : job.title;
  // Rodapés: vagas usam os das configurações, achadinhos o aviso de afiliado e outros posts vão sem rodapé
  const footer = isOffer
    ? settings.offer_append_footer?.value === "1" ? settings.offer_footer?.value || "" : ""
    : !isPost && settings.append_footer.value === "1" ? settings.message_footer.value : "";
  const igFooter = isOffer
    ? settings.offer_append_footer?.value === "1" ? waToPlain(settings.offer_footer?.value || "") : ""
    : !isPost && settings.ig_append_footer?.value === "1" ? settings.ig_footer?.value || "" : "";
  const defaultWhen = new Date(Date.now() + 60 * 60000);
  defaultWhen.setMinutes(0, 0, 0);
  const igPreview = { format: "feed", cache: {} };

  const m = openModal(`
    <div class="modal-head"><h2>${editing ? "Editar agendamento" : isOffer ? "Publicar oferta" : isPost ? "Publicar post" : "Publicar vaga"} · ${esc(title)}</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
    <div class="modal-body">
      <div class="publish">
        <div>
          <div class="field">
            <label for="ptext">Texto que será enviado</label>
            <textarea id="ptext" rows="11">${esc(draft.text)}</textarea>
            <span class="hint">As alterações valem para este envio.${footer ? (isOffer ? " O aviso de link de afiliado é adicionado automaticamente." : " O rodapé padrão do WhatsApp é adicionado automaticamente.") : ""}${isOffer && settings[job?.offer?.platform === "lomadee" ? "lomadee_track_groups" : "shopee_track_groups"]?.value === "1" ? " Cada grupo recebe um link com rastreio próprio." : ""}</span>
          </div>
          ${!editing && canEdit(areaOf(job)) ? `<label class="check" style="margin-bottom:14px"><input type="checkbox" id="save-text"> Salvar este texto também na biblioteca</label>` : ""}
          ${draft.image ? `<label class="check" style="margin-bottom:18px"><input type="checkbox" id="send-image" ${draft.sendImage ? "checked" : ""}> Enviar com a imagem no WhatsApp</label>` : `<p class="small muted" style="margin-top:0">Sem imagem: no WhatsApp vai só o texto, e o Instagram fica indisponível.</p>`}

          <div class="label" style="margin-bottom:8px">Quando publicar?</div>
          <div class="when">
            <label><input type="radio" name="when" value="now" ${editing ? "" : "checked"}><div><strong>Publicar agora</strong><span>Envia imediatamente</span></div></label>
            <label><input type="radio" name="when" value="later" ${editing ? "checked" : ""}><div><strong>Agendar</strong><span>Escolha data e hora</span></div></label>
          </div>
          <div class="field" id="when-field">
            <input type="datetime-local" id="pwhen" value="${toLocalInput(editing ? post.scheduled_at : defaultWhen)}" min="${toLocalInput(new Date())}">
          </div>

          <div class="dest-head"><span class="label">${icon("groups")}WhatsApp (${choices.length})</span><span class="spacer"></span>
            ${choices.length ? `<button class="btn ghost sm" id="all">Marcar todos</button><button class="btn ghost sm" id="none">Limpar</button>` : ""}</div>
          ${choices.length
            ? `<div class="group-picker">${choices.map((g) => `
                <label><input type="checkbox" data-wa value="${esc(g.jid)}" ${selected.has(g.jid) ? "checked" : ""}>
                <span style="flex:1">${esc(g.name)}</span>${groupTags(g)}${g.size ? `<span class="small muted members">${fmtInt(g.size)} membros</span>` : ""}</label>`).join("")}</div>
              ${isOffer && !groups.some((g) => g.offers_enabled) ? `<p class="small muted" ${need("grupos.editar")} style="margin:6px 0 0">Dica: marque os grupos de achadinhos em <a href="#/grupos" data-close>Grupos do WhatsApp</a> para eles virem selecionados.</p>` : `<p class="small muted" ${need("grupos.editar")} style="margin:6px 0 0">Falta algum grupo? Ligue-o em <a href="#/grupos" data-close>Grupos do WhatsApp</a>.</p>`}`
            : `<div class="notice warn">Nenhum grupo ativo. <a href="#/grupos" data-close>Sincronize e ative os grupos</a> para publicar no WhatsApp.</div>`}

          <div class="dest-head" style="margin-top:18px"><span class="label">${icon("instagram")}Instagram</span></div>
          ${!igChoices.length
            ? `<div class="card card-pad small muted">Nenhuma conta do Instagram ativa para publicação. <a href="#/instagram" data-close>Conectar contas</a>.</div>`
            : !draft.image
            ? `<div class="card card-pad small muted">O Instagram exige imagem. Adicione uma imagem na biblioteca para publicar lá.</div>`
            : `<div class="ig-picker">${igChoices.map((a) => `
                <div class="ig-acc">
                  <div class="ig-acc-name">${a.picture_url ? `<img src="${esc(a.picture_url)}" alt="">` : `<span class="avatar ig sm">${icon("instagram")}</span>`}<strong>@${esc(a.username)}</strong></div>
                  <div class="chips">${Object.entries(IG_FORMATS).map(([f, l]) => `
                    <label class="chip"><input type="checkbox" data-ig="${esc(a.id)}" data-format="${f}" ${igSelected.has(`${a.id}:${f}`) ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
                </div>`).join("")}</div>
              <div id="ig-caption-box" class="hidden" style="margin-top:12px">
                <label class="check" style="margin-bottom:8px"><input type="checkbox" id="ig-same" ${draft.igCaption ? "" : "checked"}> Legenda do Instagram igual ao texto (sem a formatação do WhatsApp)</label>
                <textarea id="igcap" rows="6" class="${draft.igCaption ? "" : "hidden"}" placeholder="Legenda para o feed e reels">${esc(draft.igCaption)}</textarea>
                <p class="small muted" style="margin:6px 0 0">${igFooter ? (isOffer ? "O aviso de afiliado é adicionado automaticamente. " : "O rodapé do Instagram (hashtags) é adicionado automaticamente. ") : ""}Stories não têm legenda.${isOffer ? " No Instagram o link não fica clicável: use o link na bio ou os stories." : ""}</p>
              </div>`}
        </div>
        <div>
          <div class="tabs prev-tabs" id="prev-tabs"><button data-prev="wa" class="active">WhatsApp</button><button data-prev="ig">Instagram</button></div>
          <div id="prev-wa"><div class="wa"><div class="wa-bubble" id="ppreview"></div></div></div>
          <div id="prev-ig" class="hidden">
            ${draft.image ? `<div class="tabs prev-formats" id="prev-formats">${Object.entries(IG_FORMATS).map(([f, l]) => `<button data-pf="${f}" class="${f === "feed" ? "active" : ""}">${l}</button>`).join("")}</div>
            <div class="ig-phone"><div class="ig-media" id="ig-media"></div><div class="ig-cap" id="ig-cap"></div></div>`
            : `<div class="card card-pad small muted">Sem imagem para o Instagram.</div>`}
          </div>
        </div>
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn secondary" data-close>Cancelar</button>
      <button class="btn" id="confirm">${icon("send")}<span></span></button>
    </div>`);
  const el = m.el;
  const f = (s) => $(s, el);

  function whenMode() {
    return $("input[name=when]:checked", el).value;
  }
  function igSelection() {
    return $$("[data-ig]:checked", el).map((c) => ({ account_id: c.dataset.ig, format: c.dataset.format }));
  }
  function igCaptionText() {
    const own = f("#ig-same") && !f("#ig-same").checked ? f("#igcap").value.trim() : "";
    let body = (own || waToPlain(f("#ptext").value)).trim();
    if (igFooter && !body.includes(igFooter.trim())) body = body ? `${body}\n\n${igFooter.trim()}` : igFooter.trim();
    return body;
  }
  async function renderIgMedia() {
    const box = f("#ig-media");
    if (!box) return;
    const fmt = igPreview.format;
    box.className = `ig-media ${fmt}`;
    if (fmt === "feed") {
      box.innerHTML = `<img src="${imgUrl(draft.image)}" alt="">`;
    } else if (igPreview.cache[fmt]) {
      const p = igPreview.cache[fmt];
      box.innerHTML = p.video ? `<video src="${esc(p.url)}" autoplay loop muted playsinline></video>` : `<img src="${esc(p.url)}" alt="">`;
    } else {
      box.innerHTML = `<div class="ig-busy"><span class="spin"></span>${fmt === "reel" ? "Gerando o vídeo do Reels…" : "Montando o story…"}</div>`;
      try {
        igPreview.cache[fmt] = await api("/instagram/preview-media", { method: "POST", body: { image: draft.image, format: fmt } });
        if (igPreview.format === fmt) renderIgMedia();
      } catch (err) {
        box.innerHTML = `<div class="ig-busy">${esc(err.message)}</div>`;
      }
    }
    const cap = f("#ig-cap");
    cap.classList.toggle("hidden", fmt === "story");
    cap.textContent = igCaptionText();
  }
  function sync() {
    const text = f("#ptext").value;
    const withImage = draft.image && (f("#send-image")?.checked ?? false);
    let full = text.trim();
    if (footer && !full.includes(footer.trim())) full = `${full}\n\n${footer.trim()}`;
    f("#ppreview").innerHTML = `${withImage ? `<img src="${imgUrl(draft.image)}" alt="">` : ""}<div class="wa-text">${waFormat(full)}</div><div class="wa-time">${whenMode() === "now" ? "agora" : esc(fmtDate(new Date(f("#pwhen").value)))}</div>`;
    f("#when-field").classList.toggle("hidden", whenMode() !== "later");
    const ig = igSelection();
    f("#ig-caption-box")?.classList.toggle("hidden", !ig.some((t) => t.format !== "story"));
    if (f("#igcap")) f("#igcap").classList.toggle("hidden", f("#ig-same").checked);
    if (f("#ig-cap") && !f("#prev-ig").classList.contains("hidden")) f("#ig-cap").textContent = igCaptionText();
    const count = $$("[data-wa]:checked", el).length + ig.length;
    const what = `${count} destino${count === 1 ? "" : "s"}`;
    f("#confirm span").textContent = whenMode() === "now" ? `Publicar agora em ${what}` : editing ? "Salvar agendamento" : `Agendar para ${what}`;
    f("#confirm").disabled = count === 0;
  }
  el.addEventListener("input", sync);
  el.addEventListener("change", sync);
  f("#all")?.addEventListener("click", () => { $$("[data-wa]", el).forEach((c) => (c.checked = true)); sync(); });
  f("#none")?.addEventListener("click", () => { $$("[data-wa]", el).forEach((c) => (c.checked = false)); sync(); });
  $$("[data-prev]", el).forEach((b) => (b.onclick = () => {
    $$("[data-prev]", el).forEach((x) => x.classList.toggle("active", x === b));
    f("#prev-wa").classList.toggle("hidden", b.dataset.prev !== "wa");
    f("#prev-ig").classList.toggle("hidden", b.dataset.prev !== "ig");
    if (b.dataset.prev === "ig") renderIgMedia();
  }));
  $$("[data-pf]", el).forEach((b) => (b.onclick = () => {
    $$("[data-pf]", el).forEach((x) => x.classList.toggle("active", x === b));
    igPreview.format = b.dataset.pf;
    renderIgMedia();
  }));
  // Marcar um formato do Instagram já mostra a prévia dele
  $$("[data-ig]", el).forEach((c) => c.addEventListener("change", () => {
    if (!c.checked) return;
    $$("[data-prev]", el).find((b) => b.dataset.prev === "ig")?.click();
    $$("[data-pf]", el).find((b) => b.dataset.pf === c.dataset.format)?.click();
  }));

  f("#confirm").onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const mode = whenMode();
      let scheduled_at = null;
      if (mode === "later") {
        const d = new Date(f("#pwhen").value);
        if (Number.isNaN(d.getTime())) throw new Error("Escolha a data e hora do agendamento.");
        scheduled_at = d.toISOString();
      }
      const body = {
        text: f("#ptext").value,
        send_image: Boolean(draft.image && f("#send-image")?.checked),
        group_jids: $$("[data-wa]:checked", el).map((c) => c.value),
        instagram: igSelection(),
        ig_caption: f("#ig-same") && !f("#ig-same").checked ? f("#igcap").value : null,
        scheduled_at,
      };
      if (editing) {
        await api(`/posts/${post.id}`, { method: "PUT", body });
        if (mode === "now") await api(`/posts/${post.id}/send-now`, { method: "POST" }).catch(() => {});
      } else {
        await api("/posts", { method: "POST", body: { ...body, job_id: job.id, save_text_to_job: f("#save-text")?.checked } });
      }
      m.close();
      toast(mode === "now" ? "Publicando… acompanhe no histórico." : "Publicação agendada!", "success");
      reloadView();
    });

  sync();
}

// ------------------------------------------------------------------ agendamentos e histórico
const STATUS = {
  scheduled: ["Agendada", "brand"],
  sending: ["Enviando", ""],
  sent: ["Enviada", "ok"],
  partial: ["Parcial", "warn"],
  failed: ["Falhou", "danger"],
  canceled: ["Cancelada", ""],
};
const TARGET_STATUS = { pending: ["", ""], sent: ["✓", "ok"], failed: ["✕", "danger"] };
const smallIcon = (name) => icon(name).replace("<svg", '<svg width="12" height="12"');

function targetBadge(t, history) {
  const [mark, tcls] = TARGET_STATUS[t.status] || ["", ""];
  const ig = t.channel === "instagram";
  const inner = `${mark ? `${mark} ` : ""}${ig ? smallIcon("instagram") : ""}${esc(t.group_name)}`;
  const title = esc(t.error || (ig ? "Instagram" : "Grupo do WhatsApp"));
  if (ig && t.permalink) {
    return `<a class="badge ${tcls} badge-btn" href="${esc(t.permalink)}" target="_blank" rel="noopener" title="Abrir no Instagram">${inner}</a>`;
  }
  const pendingNote = !history && t.status === "pending" && t.error ? " info" : "";
  return `<span class="badge ${history ? tcls : pendingNote}" title="${title}">${inner}</span>`;
}

function postRow(p, history) {
  const [label, cls] = STATUS[p.status] || [p.status, ""];
  const failed = p.targets.filter((t) => t.status === "failed");
  return `
    <article class="card post">
      <div class="post-thumb">${p.image && p.send_image ? `<img src="${imgUrl(p.image)}" alt="" loading="lazy">` : icon("send")}</div>
      <div style="min-width:0">
        <div class="post-head"><h3>${esc(p.job_title)}</h3>${p.status === "scheduled" ? "" : `<span class="badge ${cls}">${label}</span>`}${p.kind === "post" ? '<span class="badge">Post</span>' : ""}${p.auto ? `<span class="badge" title="Criada pela automação do Instagram">${smallIcon("bolt")}Automática</span>` : ""}</div>
        <div class="post-when">${history
          ? `${p.status === "canceled" ? "Cancelada em" : "Concluída em"} ${fmtDate(p.finished_at || p.scheduled_at)}`
          : `${icon("calendar").replace("<svg", '<svg width="14" height="14" style="vertical-align:-2px"')} ${fmtDate(p.scheduled_at)} <span class="muted" style="font-weight:500">(${esc(fmtRelative(p.scheduled_at))})</span>`}</div>
        <div class="post-text">${esc(waToPlain(p.text || "").replace(/\s+/g, " "))}</div>
        <div class="post-targets">${p.targets.map((t) => targetBadge(t, history)).join("")}</div>
        ${!history ? p.targets.filter((t) => t.status === "pending" && t.error).map((t) => `<div class="small" style="color:var(--warn);margin-top:4px">${esc(t.group_name)}: ${esc(t.error)}</div>`).join("") : ""}
        ${history && failed.length ? failed.map((t) => `<div class="target-error"><strong>${esc(t.group_name)}:</strong> ${esc(t.error)}</div>`).join("") : ""}
        ${p.created_by_name ? `<div class="small muted" style="margin-top:6px">Por ${esc(p.created_by_name)}</div>` : ""}
      </div>
      <div class="post-actions">
        ${p.status === "scheduled" ? `
          <button class="btn soft sm" ${need("envios.editar", "publicar")} data-act="now" data-id="${p.id}">${icon("zap")}Enviar agora</button>
          <button class="btn secondary sm" ${need("envios.editar", "publicar")} data-act="date" data-id="${p.id}" title="Alterar data" aria-label="Alterar data">${icon("calendar")}<span>Alterar data</span></button>
          <button class="btn secondary sm" ${need("envios.editar", "publicar")} data-act="edit" data-id="${p.id}" title="Editar envio" aria-label="Editar envio">${icon("edit")}<span>Editar envio</span></button>
          <button class="btn danger sm" ${need("envios.editar")} data-act="cancel" data-id="${p.id}" title="Cancelar envio" aria-label="Cancelar envio">${icon("x")}<span>Cancelar</span></button>` : ""}
        ${["failed", "partial"].includes(p.status) ? `<button class="btn soft sm" ${need("envios.editar", "publicar")} data-act="retry" data-id="${p.id}">${icon("refresh")}Reenviar falhas</button>` : ""}
        ${history && p.job_id ? `<button class="btn secondary sm" ${need("publicar")} data-act="again" data-id="${p.id}">${icon("send")}Publicar de novo</button>` : ""}
        ${history ? `<button class="btn ghost sm" ${need("envios.editar", "excluir")} data-act="delete" data-id="${p.id}">${icon("trash")}Remover</button>` : ""}
      </div>
    </article>`;
}

async function renderPostList(view, history) {
  view.innerHTML = `<div class="muted">Carregando…</div>`;
  let timer;
  async function load() {
    const posts = await api(`/posts${history ? "?view=history" : ""}`);
    if (!view.isConnected) return;
    if (!posts.length) {
      view.innerHTML = `<div class="card empty">${icon(history ? "history" : "clock")}<h3>${history ? "Nenhum envio ainda" : "Nada agendado"}</h3>
        <p>${history ? "As publicações enviadas aparecerão aqui." : "Abra a biblioteca (vagas ou outros posts) e clique em Publicar para agendar."}</p>
        ${history ? "" : `<a class="btn" ${need("vagas.ver")} href="#/vagas">${icon("library")}Ir para a biblioteca</a>`}</div>`;
    } else {
      view.innerHTML = `<div class="posts">${posts.map((p) => postRow(p, history)).join("")}</div>`;
    }
    $$("[data-act]", view).forEach((b) => (b.onclick = () => act(b.dataset.act, Number(b.dataset.id), b, posts)));
    // Atualiza sozinho enquanto houver envios em andamento.
    clearTimeout(timer);
    if (posts.some((p) => p.status === "sending") || (!history && posts.some((p) => new Date(p.scheduled_at) <= new Date(Date.now() + 60000)))) {
      timer = setTimeout(() => view.isConnected && load(), 5000);
    }
  }
  async function act(action, id, btn, posts) {
    const post = posts.find((p) => p.id === id);
    if (action === "edit") return openPublish({ post });
    if (action === "date") return openReschedule(post, load);
    if (action === "again") return openPublish({ jobId: post.job_id });
    if (action === "cancel") {
      if (!(await confirmDialog({ title: "Cancelar publicação", message: `A publicação de "${post.job_title}" não será enviada.`, confirm: "Cancelar publicação", danger: true }))) return;
    }
    if (action === "delete") {
      if (!(await confirmDialog({ title: "Remover do histórico", message: "Este registro de envio será apagado.", confirm: "Remover", danger: true }))) return;
    }
    await withBusy(btn, async () => {
      if (action === "now") await api(`/posts/${id}/send-now`, { method: "POST" });
      if (action === "cancel") await api(`/posts/${id}/cancel`, { method: "POST" });
      if (action === "retry") await api(`/posts/${id}/retry`, { method: "POST" });
      if (action === "delete") await api(`/posts/${id}`, { method: "DELETE" });
      const msgs = { now: "Enviando agora…", cancel: "Publicação cancelada.", retry: "Reenviando para os grupos com falha…", delete: "Registro removido." };
      toast(msgs[action], "success");
      if (action === "retry" || action === "now") {
        setTimeout(load, 1500);
      } else load();
    });
  }
  view._reload = load;
  await load().catch((err) => toast(err.message, "error"));
}

function renderScheduled(view) {
  return renderPostList(view, false);
}
function renderHistory(view) {
  return renderPostList(view, true);
}

// ------------------------------------------------------------------ grupos
// ------------------------------------------------------------------ achadinhos (afiliados)
const offerState = { tab: "ofertas", search: { keyword: "", sort: "relevance", page: 1, items: [], hasNext: false, done: false } };
const OFFER_SORTS = [
  ["relevance", "Relevância"],
  ["sales", "Mais vendidos"],
  ["commission", "Maior comissão"],
  ["price_asc", "Menor preço"],
  ["price_desc", "Maior preço"],
];
const TEMPLATE_FIELDS = [
  ["titulo", "Nome do produto"],
  ["preco", "Preço"],
  ["preco_original", "Preço antes do desconto"],
  ["desconto", "% de desconto"],
  ["avaliacao", "Nota"],
  ["vendidos", "Vendidos"],
  ["loja", "Loja"],
  ["link", "Link de afiliado"],
];
const LOMADEE_FIELDS = [
  ...TEMPLATE_FIELDS.filter(([k]) => !["avaliacao", "vendidos"].includes(k)),
  ["descricao", "Descrição do produto"],
];
const moneyInput = (v) => (v == null || v === "" ? "" : Number(v).toFixed(2).replace(".", ","));

async function renderOffers(view) {
  view._reload = null;
  const [status, s] = await Promise.all([api("/offers/status"), loadSettings(true)]);
  if (!can("achadinhos.editar") && ["buscar"].includes(offerState.tab)) offerState.tab = "ofertas";
  if (!can("configuracoes.editar") && offerState.tab === "config") offerState.tab = "ofertas";
  const tab = (key, ico, label) => `<button data-oftab="${key}" class="${offerState.tab === key ? "active" : ""}">${smallIcon(ico)} ${label}</button>`;
  view.innerHTML = `
    <div class="toolbar">
      <div class="tabs page-tabs">${tab("ofertas", "bag", "Ofertas")}${tab("prontos", "sparkles", `Posts prontos${status.ready ? ` <span class="tab-count">${status.ready}</span>` : ""}`)}${can("achadinhos.editar") ? tab("buscar", "search", "Buscar na Shopee") : ""}${can("configuracoes.editar") ? tab("config", "settings", "Configuração") : ""}</div>
    </div>
    ${offerState.tab !== "config" && can("configuracoes.editar") && ((!status.shopee && !status.lomadee) || !status.groups)
      ? `<div class="card card-pad setup-steps">
          <strong>Para começar a divulgar:</strong>
          <span class="${status.shopee || status.lomadee ? "done" : ""}">${icon(status.shopee || status.lomadee ? "checkCircle" : "zap")}${status.shopee || status.lomadee ? `${[status.lomadee && "Lomadee", status.shopee && "Shopee"].filter(Boolean).join(" e ")} conectada${status.shopee && status.lomadee ? "s" : ""}` : `<button class="link-btn" data-goto="config">Conecte a Lomadee ou a Shopee</button>`}</span>
          <span class="${status.groups ? "done" : ""}">${icon(status.groups ? "checkCircle" : "groups")}${status.groups ? `${status.groups} grupo(s) de achadinhos` : `<a href="#/grupos">Marque os grupos que recebem achadinhos</a>`}</span>
          ${status.shopee || status.lomadee ? "" : `<span class="small muted">Sem a API você ainda pode cadastrar ofertas manualmente, com o link gerado no site de afiliados.</span>`}
        </div>`
      : ""}
    <div id="of-box"></div>`;
  showActiveTab(view);
  $$("[data-oftab]", view).forEach((b) => (b.onclick = () => {
    offerState.tab = b.dataset.oftab;
    renderOffers(view);
  }));
  $$("[data-goto]", view).forEach((b) => (b.onclick = () => {
    offerState.tab = b.dataset.goto;
    renderOffers(view);
  }));
  const box = $("#of-box", view);
  if (offerState.tab === "prontos") return renderReadyPosts(box, s, status, () => renderOffers(view));
  if (offerState.tab === "buscar") return renderOfferSearch(box, status);
  if (offerState.tab === "config") return renderOfferConfig(box, s, status, () => renderOffers(view));
  await renderLibrary(box, "offer");
  view._reload = box._reload;
}

/** Posts prontos da Lomadee: foto, descrição, preço e link de afiliado, esperando só a publicação. */
async function renderReadyPosts(box, s, status, reload) {
  const v = (k) => s[k]?.value ?? "";
  if (!status.lomadee) {
    box.innerHTML = `<div class="card empty">${icon("sparkles")}<h3>Conecte a sua Lomadee</h3>
      <p>O painel busca produtos das lojas parceiras e deixa posts prontos para os grupos, com foto, descrição, preço e o seu link de afiliado.</p>
      <button class="btn" id="go-config" ${need("configuracoes.editar")}>${icon("settings")}Configurar a Lomadee</button></div>`;
    $("#go-config", box).onclick = () => {
      offerState.tab = "config";
      reload();
    };
    return;
  }
  const jobs = await api(`/jobs?${new URLSearchParams({ status: "review", kind: "offer", sort: "created" })}`);
  const form = (offerState.ready ||= { keywords: v("lomadee_keywords"), brand: "", min: v("lomadee_min_discount") || "0", max: v("lomadee_max_price"), count: "6" });
  const refill = status.refill || {};
  const opt = (list, current) => list.map(([val, label]) => `<option value="${val}" ${String(current) === val ? "selected" : ""}>${label}</option>`).join("");
  const minOptions = [["0", "Todos"], ["10", "10% ou +"], ["20", "20% ou +"], ["30", "30% ou +"], ["50", "50% ou +"]];
  if (!minOptions.some(([val]) => val === form.min)) minOptions.push([form.min, `${form.min}% ou +`]);
  box.innerHTML = `
    <form class="card card-pad ready-form" ${need("achadinhos.editar")} id="rd-form">
      <div class="field wide"><label for="rd-kw">Temas</label><input id="rd-kw" type="text" value="${esc(form.keywords)}" placeholder="Ex.: air fryer, fone bluetooth, panela" required>
        <span class="hint">Separe por vírgula. O painel alterna entre os temas.</span></div>
      <div class="field"><label for="rd-brand">Loja</label><input id="rd-brand" type="text" value="${esc(form.brand)}" placeholder="Todas"></div>
      <div class="field"><label for="rd-min">Desconto</label><select id="rd-min">${opt(minOptions, form.min)}</select></div>
      <div class="field"><label for="rd-max">Preço até (R$)</label><input id="rd-max" type="text" inputmode="decimal" value="${esc(form.max)}" placeholder="Sem limite"></div>
      <div class="field"><label for="rd-count">Quantos</label><select id="rd-count">${opt([["3", "3 posts"], ["6", "6 posts"], ["12", "12 posts"]], form.count)}</select></div>
      <button class="btn" type="submit">${icon("sparkles")}Buscar posts</button>
    </form>
    <p class="small muted ready-note">${v("lomadee_auto") === "1"
      ? `A fila é reposta toda manhã com os temas da configuração.${refill.error ? ` <span style="color:var(--danger)">Última tentativa: ${esc(refill.error)}</span>` : refill.at ? ` Última reposição ${esc(fmtRelative(refill.at))}${refill.created ? `, com ${refill.created} post(s)` : ""}.${refill.note ? ` ${esc(refill.note)}` : ""}` : ""}`
      : "Reposição automática desligada."} <button type="button" class="link-btn" ${need("configuracoes.editar")} id="rd-config">Configurar</button></p>
    <div id="rd-list"></div>`;
  const f = (sel) => $(sel, box);
  f("#rd-config").onclick = () => {
    offerState.tab = "config";
    reload();
  };
  f("#rd-list").innerHTML = jobs.length
    ? `<div class="ready-list">${jobs.map(readyCard).join("")}</div>`
    : `<div class="card empty">${icon("sparkles")}<h3>Nenhum post pronto agora</h3><p>Escolha os temas acima e clique em <strong>Buscar posts</strong>.</p></div>`;
  f("#rd-form").onsubmit = (e) => {
    e.preventDefault();
    Object.assign(form, { keywords: f("#rd-kw").value.trim(), brand: f("#rd-brand").value.trim(), min: f("#rd-min").value, max: f("#rd-max").value.trim(), count: f("#rd-count").value });
    withBusy($("button[type=submit]", box), async () => {
      const r = await api("/lomadee/generate", { method: "POST", body: { keywords: form.keywords, brand: form.brand, min_discount: form.min, max_price: form.max, count: form.count } });
      if (r.created.length) toast(`${r.created.length} post(s) pronto(s) para publicar.`, "success");
      if (r.note) toast(r.note, r.created.length ? "" : "error");
      if (r.created.length && box.isConnected) reload();
    }, "Buscando e conferindo preços (até 1 min)…");
  };
  $$("[data-ready]", box).forEach((b) => (b.onclick = () => {
    const id = Number(b.dataset.id);
    if (b.dataset.ready === "publish") return openPublish({ jobId: id });
    if (b.dataset.ready === "edit") return openJobEditor(id);
    return withBusy(b, async () => {
      await api(`/jobs/${id}`, { method: "DELETE" });
      toast("Post descartado. Este produto não volta nos próximos 30 dias.", "success");
      reload();
    });
  }));
}

function readyCard(j) {
  const o = j.offer || {};
  return `
    <article class="card ready">
      <div class="wa"><div class="wa-bubble">${j.image ? `<img src="${imgUrl(j.image)}" alt="" loading="lazy">` : ""}<div class="wa-text">${waFormat(j.text)}</div></div></div>
      <div class="ready-foot">
        <div class="commission">${o.commission_rate != null ? `Comissão <strong>${fmtPct(o.commission_rate)}</strong>${o.commission ? ` · ~${fmtBrl(o.commission)} por venda` : ""}` : "Comissão não informada"}</div>
        <div class="small muted">Preço visto ${esc(fmtRelative(o.checked_at || j.created_at))}${o.product_url ? ` · <a href="${esc(o.product_url)}" target="_blank" rel="noopener">Ver na loja</a>` : ""}</div>
        <div class="ready-actions">
          <button class="btn soft sm" ${need("publicar")} data-ready="publish" data-id="${j.id}">${icon("send")}Publicar</button>
          <button class="btn secondary sm" ${need("achadinhos.editar")} data-ready="edit" data-id="${j.id}" title="Editar" aria-label="Editar">${icon("edit")}</button>
          <button class="btn danger sm" ${need("achadinhos.editar")} data-ready="discard" data-id="${j.id}" title="Descartar" aria-label="Descartar">${icon("x")}</button>
        </div>
      </div>
    </article>`;
}

/** Cartão de produto da Shopee (busca e consulta por link). */
function productCard(p, { action = true } = {}) {
  const inLibrary = p.job_id && p.job_status !== "archived";
  return `
    <article class="card product">
      <div class="product-img">${p.image_url ? `<img src="${esc(p.image_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : icon("image")}
        ${p.discount_rate ? `<span class="product-off">-${p.discount_rate}%</span>` : ""}</div>
      <div class="product-body">
        <h3 title="${esc(p.product_name)}">${esc(p.product_name)}</h3>
        <div class="offer-line"><strong class="offer-price">${p.price != null ? fmtBrl(p.price) : "—"}</strong>${p.price_max && p.price_max > p.price ? `<span class="small muted">até ${fmtBrl(p.price_max)}</span>` : ""}</div>
        <div class="small muted">${[p.rating ? `⭐ ${Number(p.rating).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}` : "", p.sales ? `${fmtInt(p.sales)} vendidos` : "", p.shop_name].filter(Boolean).map(esc).join(" · ")}</div>
        <div class="commission">${p.commission_rate != null ? `Comissão <strong>${fmtPct(p.commission_rate)}</strong>${p.commission ? ` · ~${fmtBrl(p.commission)} por venda` : ""}` : "Comissão não informada"}</div>
      </div>
      ${action
        ? `<div class="product-actions">
            ${inLibrary
              ? `<button class="btn secondary sm" data-open="${p.job_id}">${icon("check")}Na biblioteca</button>`
              : `<button class="btn soft sm" data-add="${esc(p.item_id)}" data-shop="${esc(p.shop_id)}">${icon("plus")}Adicionar</button>`}
            ${p.product_url ? `<a class="btn ghost sm" href="${esc(p.product_url)}" target="_blank" rel="noopener" title="Ver na Shopee">${icon("external")}</a>` : ""}
          </div>`
        : ""}
    </article>`;
}

async function renderOfferSearch(box, status) {
  const st = offerState.search;
  if (!status.shopee) {
    box.innerHTML = `<div class="card empty">${icon("search")}<h3>Busca indisponível</h3>
      <p>Para buscar produtos e gerar links de afiliado automaticamente, conecte a API de afiliados da Shopee na aba Configuração.</p>
      <button class="btn" id="go-config" ${need("configuracoes.editar")}>${icon("settings")}Configurar a Shopee</button></div>`;
    $("#go-config", box).onclick = () => {
      offerState.tab = "config";
      renderOffers($("#view"));
    };
    return;
  }
  box.innerHTML = `
    <form class="toolbar" id="of-search">
      <input type="search" id="of-q" placeholder="O que você quer divulgar? (ex.: fone bluetooth, air fryer, organizador)" value="${esc(st.keyword)}" style="flex:1;min-width:220px">
      <label class="sort-label"><span>Ordenar por</span>
        <select id="of-sort">${OFFER_SORTS.map(([v, l]) => `<option value="${v}" ${st.sort === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <button class="btn" type="submit">${icon("search")}Buscar</button>
    </form>
    <div id="of-results"></div>`;
  const results = $("#of-results", box);
  const paint = () => {
    if (!st.done) {
      results.innerHTML = `<div class="card empty">${icon("bag")}<h3>Encontre produtos para divulgar</h3><p>A busca mostra preço, desconto e quanto você ganha de comissão em cada venda. Ordene por <strong>maior comissão</strong> ou <strong>mais vendidos</strong> para achar as melhores ofertas.</p></div>`;
      return;
    }
    if (!st.items.length) {
      results.innerHTML = `<div class="card empty">${icon("search")}<h3>Nenhum produto encontrado</h3><p>Tente outra palavra ou outra ordenação.</p></div>`;
      return;
    }
    results.innerHTML = `<div class="products">${st.items.map((p) => productCard(p)).join("")}</div>
      ${st.hasNext ? `<div style="text-align:center;margin-top:18px"><button class="btn secondary" id="of-more">Carregar mais</button></div>` : ""}`;
    $$("[data-add]", results).forEach((b) => (b.onclick = () =>
      withBusy(b, async () => {
        const item = st.items.find((p) => p.item_id === b.dataset.add);
        const { id } = await api("/offers", { method: "POST", body: { item_id: b.dataset.add, shop_id: b.dataset.shop, image_mode: state.settings?.offer_image?.value || "photo" } });
        Object.assign(item, { job_id: id, job_status: "active" });
        toast("Oferta adicionada à biblioteca.", "success");
        paint();
      }, "Adicionando…")));
    $$("[data-open]", results).forEach((b) => (b.onclick = () => openJobEditor(Number(b.dataset.open))));
    $("#of-more", results)?.addEventListener("click", (e) => withBusy(e.currentTarget, () => run(st.page + 1), "Carregando…"));
  };
  async function run(page) {
    const params = new URLSearchParams({ keyword: st.keyword, sort: st.sort, page });
    const r = await api(`/shopee/search?${params}`);
    st.items = page === 1 ? r.items : [...st.items, ...r.items];
    st.page = page;
    st.hasNext = r.hasNextPage;
    st.done = true;
    paint();
  }
  $("#of-search", box).onsubmit = (e) => {
    e.preventDefault();
    st.keyword = $("#of-q", box).value.trim();
    st.sort = $("#of-sort", box).value;
    const btn = e.submitter || $("button[type=submit]", box);
    withBusy(btn, () => run(1), "Buscando…");
  };
  paint();
}

/** Adicionar oferta: pelo link da Shopee (com a API) ou cadastro manual. */
async function openOfferAdd() {
  const [status, settings] = await Promise.all([api("/offers/status"), loadSettings()]);
  const defMode = settings.offer_image?.value || "photo";
  const modePicker = (name) => `
    <div class="label" style="margin:14px 0 8px">Imagem da oferta</div>
    <div class="when">
      <label><input type="radio" name="${name}" value="photo" ${defMode !== "card" ? "checked" : ""}><div><strong>Foto do produto</strong><span>Como aparece na Shopee</span></div></label>
      <label><input type="radio" name="${name}" value="card" ${defMode === "card" ? "checked" : ""}><div><strong>Arte com preço</strong><span>Foto, preço e desconto</span></div></label>
    </div>`;
  let mode = status.shopee ? "link" : "manual";
  let found = null;
  let photo = null;
  const m = openModal(`
    <div class="modal-head"><h2>Adicionar oferta</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
    <div class="modal-body">
      <div class="tabs" style="margin-bottom:16px"><button data-mode="link">${smallIcon("link")} Link da Shopee</button><button data-mode="manual">${smallIcon("edit")} Cadastro manual</button></div>
      <div id="add-link">
        ${status.shopee
          ? `<form class="row" id="lookup"><input type="url" id="of-url" placeholder="Cole o link do produto (shopee.com.br ou s.shopee.com.br)" style="flex:1;min-width:220px" required>
              <button class="btn" type="submit">${icon("search")}Buscar</button></form>
            <p class="small muted" style="margin:6px 0 0">No app da Shopee: abra o produto → Compartilhar → Copiar link.</p>
            <div id="found" style="margin-top:14px"></div>`
          : `<div class="card card-pad small">A busca pelo link precisa da API de afiliados da Shopee. <a href="#/achadinhos" data-close id="cfg-link">Configure a API</a> ou use o <strong>cadastro manual</strong> com o link gerado no site de afiliados.</div>`}
      </div>
      <div id="add-manual" class="hidden">
        <div class="grid-2 offer-manual">
          <div>
            <div class="label" style="margin-bottom:6px">Foto do produto *</div>
            <div class="dropzone" id="mdz" tabindex="0">${icon("image")}<strong style="color:var(--text)">Arraste a foto aqui</strong><span class="small">ou clique para escolher</span></div>
            <input type="file" id="mfile" accept="image/*" hidden>
          </div>
          <div>
            <div class="field"><label for="m-name">Nome do produto *</label><input id="m-name" type="text" placeholder="Ex.: Fone Bluetooth sem fio"></div>
            <div class="grid-2">
              <div class="field"><label for="m-price">Preço (R$) *</label><input id="m-price" type="text" inputmode="decimal" placeholder="49,90"></div>
              <div class="field"><label for="m-orig">Preço antes</label><input id="m-orig" type="text" inputmode="decimal" placeholder="Opcional"></div>
            </div>
            <div class="field"><label for="m-link">Link de afiliado *</label><input id="m-link" type="url" placeholder="https://s.shopee.com.br/..."><span class="hint">Gere em affiliate.shopee.com.br → Link personalizado.</span></div>
          </div>
        </div>
        ${modePicker("m-mode")}
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn secondary" data-close>Cancelar</button>
      <button class="btn secondary" id="of-save" disabled>Salvar na biblioteca</button>
      <button class="btn" id="of-save-pub" disabled>${icon("send")}Salvar e publicar</button>
    </div>`);
  const el = m.el;
  const f = (s) => $(s, el);
  $("#cfg-link", el)?.addEventListener("click", () => (offerState.tab = "config"));

  function canSave() {
    if (mode === "link") return Boolean(found);
    return Boolean(photo && f("#m-name").value.trim() && f("#m-price").value.trim() && f("#m-link").value.trim());
  }
  function sync() {
    $$("[data-mode]", el).forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    f("#add-link").classList.toggle("hidden", mode !== "link");
    f("#add-manual").classList.toggle("hidden", mode !== "manual");
    f("#of-save").disabled = f("#of-save-pub").disabled = !canSave();
  }
  $$("[data-mode]", el).forEach((b) => (b.onclick = () => {
    mode = b.dataset.mode;
    sync();
  }));
  el.addEventListener("input", sync);

  f("#lookup")?.addEventListener("submit", (e) => {
    e.preventDefault();
    withBusy(e.submitter || $("button[type=submit]", f("#lookup")), async () => {
      found = null;
      sync();
      const p = await api("/shopee/lookup", { method: "POST", body: { url: f("#of-url").value } });
      if (p.job_id && p.job_status !== "archived") {
        f("#found").innerHTML = `${productCard(p, { action: false })}<div class="card card-pad small" style="margin-top:10px">Este produto já está na biblioteca. <button class="link-btn" id="open-existing">Abrir a oferta</button> ou adicione de novo para ter outra versão.</div>${modePicker("l-mode")}`;
        f("#open-existing").onclick = () => {
          m.close();
          openJobEditor(p.job_id);
        };
      } else {
        f("#found").innerHTML = `${productCard(p, { action: false })}${modePicker("l-mode")}`;
      }
      found = p;
      sync();
    }, "Buscando…");
  });

  async function upload(file) {
    if (!file || !file.type.startsWith("image/")) return toast("Escolha um arquivo de imagem.", "error");
    const dz = f("#mdz");
    dz.insertAdjacentHTML("beforeend", `<div class="busy"><span class="spin"></span>Enviando…</div>`);
    try {
      const form = new FormData();
      form.append("image", file);
      photo = (await api("/uploads", { method: "POST", form })).image;
      dz.classList.add("has-image");
      dz.innerHTML = `<img src="${imgUrl(photo)}" alt="">`;
    } catch (err) {
      toast(err.message, "error");
      $(".busy", dz)?.remove();
    }
    sync();
  }
  const mdz = f("#mdz");
  mdz.onclick = () => f("#mfile").click();
  mdz.onkeydown = (e) => (e.key === "Enter" || e.key === " ") && f("#mfile").click();
  f("#mfile").onchange = (e) => upload(e.target.files[0]);
  mdz.ondragover = (e) => e.preventDefault();
  mdz.ondrop = (e) => {
    e.preventDefault();
    upload(e.dataTransfer.files[0]);
  };

  async function save(btn, publish) {
    const pick = (name) => $(`input[name=${name}]:checked`, el)?.value || defMode;
    const body =
      mode === "link"
        ? { item_id: found.item_id, shop_id: found.shop_id, image_mode: pick("l-mode") }
        : {
            manual: true,
            product_name: f("#m-name").value,
            price: f("#m-price").value,
            original_price: f("#m-orig").value,
            affiliate_url: f("#m-link").value,
            image: photo,
            image_mode: pick("m-mode"),
          };
    const res = await withBusy(btn, () => api("/offers", { method: "POST", body }), "Criando a oferta…");
    if (!res) return;
    m.close();
    toast("Oferta adicionada à biblioteca.", "success");
    reloadView();
    if (publish) openPublish({ jobId: res.id });
  }
  f("#of-save").onclick = (e) => save(e.currentTarget, false);
  f("#of-save-pub").onclick = (e) => save(e.currentTarget, true);
  sync();
  if (!isTouch()) setTimeout(() => (f("#of-url") || f("#m-name"))?.focus(), 50);
}

function offerMetaLine(o) {
  return [
    o.commission_rate != null ? `Comissão ${fmtPct(o.commission_rate)}${o.commission ? ` (~${fmtBrl(o.commission)} por venda)` : ""}` : "",
    o.sales ? `${fmtInt(o.sales)} vendidos` : "",
    o.shop_name || "",
    o.checked_at ? `atualizado ${fmtRelative(o.checked_at)}` : "",
  ].filter(Boolean).map(esc).join(" · ");
}

/** Bloco "Dados da oferta" do editor. */
function offerEditorBox(o) {
  if (!o) return `<div class="card card-pad small muted" style="margin-bottom:14px">Dados da oferta indisponíveis.</div>`;
  const shopee = o.platform === "shopee";
  const lomadee = o.platform === "lomadee";
  return `<div class="offer-box">
    <div class="row" style="margin-bottom:10px">
      <span class="label">${smallIcon("bag")} Dados da oferta</span>
      <span class="badge ${shopee || lomadee ? "shopee" : ""}">${shopee ? "Shopee" : lomadee ? "Lomadee" : "Manual"}</span>
      <span class="spacer"></span>
      ${o.product_url ? `<a class="btn ghost sm" href="${esc(o.product_url)}" target="_blank" rel="noopener">${icon("external")}Ver produto</a>` : ""}
      ${(shopee || lomadee) && o.item_id ? `<button type="button" class="btn secondary sm" id="of-refresh" title="Buscar o preço e o desconto atuais na loja">${icon("refresh")}Atualizar preço</button>` : ""}
    </div>
    <div class="field"><label for="of-name">Nome do produto</label><input id="of-name" type="text" value="${esc(o.product_name)}"></div>
    <div class="grid-2">
      <div class="field"><label for="of-price">Preço (R$)</label><input id="of-price" type="text" inputmode="decimal" value="${moneyInput(o.price)}"></div>
      <div class="field"><label for="of-orig">Preço antes do desconto</label><input id="of-orig" type="text" inputmode="decimal" value="${moneyInput(o.original_price)}" placeholder="Sem desconto"></div>
    </div>
    <div class="field"><label for="of-link">Link de afiliado</label><input id="of-link" type="url" value="${esc(o.affiliate_url)}">
      ${shopee || lomadee ? `<span class="hint">Na hora do envio, cada grupo recebe um link com rastreio próprio (se ativado na configuração).</span>` : ""}</div>
    <div class="small muted" id="of-meta">${offerMetaLine(o)}</div>
    <button type="button" class="link-btn" id="of-template" style="margin-top:8px">${smallIcon("refresh")} Montar o texto de novo pelo modelo</button>
  </div>`;
}

const offerFormData = (f) => ({
  product_name: f("#of-name")?.value,
  price: f("#of-price")?.value,
  original_price: f("#of-orig")?.value,
  affiliate_url: f("#of-link")?.value,
});

function bindOfferEditor({ f, id, offer, draft, setImage, syncImage, syncHints, syncPreview }) {
  if (!offer) return;
  const saveData = () => api(`/offers/${id}`, { method: "PUT", body: offerFormData(f) });
  const fill = (o) => {
    f("#of-name").value = o.product_name || "";
    f("#of-price").value = moneyInput(o.price);
    f("#of-orig").value = moneyInput(o.original_price);
    f("#of-meta").innerHTML = offerMetaLine(o);
  };
  f("#of-refresh")?.addEventListener("click", (e) =>
    withBusy(e.currentTarget, async () => {
      const r = await api(`/offers/${id}/refresh`, { method: "POST" });
      fill(r.offer);
      if (r.priceChanged) toast(`O preço mudou de ${fmtBrl(r.before.price)} para ${fmtBrl(r.offer.price)}. Monte o texto de novo pelo modelo.`, "error");
      else toast("Dados atualizados: o preço continua o mesmo.", "success");
    }, "Atualizando…"));
  f("#of-template").onclick = async (e) => {
    const current = f("#text").value.trim();
    if (current && !(await confirmDialog({ title: "Montar o texto de novo?", message: "O texto atual será substituído pelo texto do modelo, com os dados da oferta.", confirm: "Substituir texto" }))) return;
    await withBusy(e.currentTarget, async () => {
      await saveData();
      f("#text").value = (await api(`/offers/${id}/text`, { method: "POST" })).text;
      syncHints();
      syncPreview();
    });
  };
  const swap = (mode) => async (e) => {
    syncImage(mode === "card" ? "Montando a arte…" : "Buscando a foto…");
    const res = await withBusy(e.currentTarget, async () => {
      await saveData();
      return api(`/offers/${id}/image`, { method: "POST", body: { mode } });
    });
    if (res?.image) setImage(res.image);
    syncImage();
  };
  f("#of-photo").onclick = swap("photo");
  f("#of-card").onclick = swap("card");
  void draft;
}

async function renderOfferConfig(box, s, status, reload) {
  const v = (k) => s[k]?.value ?? "";
  const env = (k) => (s[k]?.fromEnv ? "disabled title=\"Definido por variável de ambiente\"" : "");
  const channels = status.lomadee ? await api("/lomadee/channels").catch((err) => ({ error: err.message })) : [];
  const channelId = v("lomadee_channel_id");
  const channelList = Array.isArray(channels) ? channels : [];
  if (channelId && !channelList.some((c) => c.id === channelId)) channelList.push({ id: channelId, name: "Canal escolhido antes" });
  box.innerHTML = `
    <section class="card card-pad offer-config lomadee-config">
      <h2 style="margin-top:0">${smallIcon("sparkles")} Lomadee: posts prontos</h2>
      <div class="grid-2 offer-config">
        <div>
          <p class="small muted" style="margin-top:0">No painel da Lomadee, abra o menu da sua conta → <strong>Credenciais de API</strong> → <strong>Nova chave</strong> e marque acesso a produtos, marcas, canais e encurtador (leitura e criação).</p>
          <div class="field"><label for="lo-key">Chave da API</label><div class="key-row"><input id="lo-key" type="password" autocomplete="new-password" value="${esc(v("lomadee_api_key"))}" placeholder="${s.lomadee_api_key?.isSet ? "" : "Cole a chave da Lomadee"}" ${env("lomadee_api_key")}><button class="btn" type="button" id="lo-connect" ${env("lomadee_api_key")}>${status.lomadee ? "Trocar" : "Conectar"}</button></div>
            <span class="hint">Fica guardada só no servidor e aparece mascarada.</span></div>
          ${status.lomadee ? `<p class="small" id="lo-status" style="margin:-4px 0 14px;color:var(${channels.error ? "--danger" : "--ok"})">${channels.error ? esc(channels.error) : `Conectada: ${channels.length} canal(is) na sua conta.`}</p>` : ""}
          <div class="field"><label for="lo-channel">Canal dos links</label>
            <select id="lo-channel"><option value="">Automático (o primeiro liberado pela loja)</option>${channelList.map((c) => `<option value="${esc(c.id)}" ${c.id === channelId ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
            <span class="hint">Para divulgar em grupos, crie um canal do tipo WhatsApp na Lomadee (Meus canais → Novo canal) e escolha-o aqui.</span></div>
          <label class="check"><input type="checkbox" id="lo-track" ${v("lomadee_track_groups") === "1" ? "checked" : ""}> Gerar um link por grupo (os pedidos da Lomadee mostram qual grupo vendeu)</label>
          <hr>
          <label class="check"><input type="checkbox" id="lo-auto" ${v("lomadee_auto") === "1" ? "checked" : ""}> Repor os posts prontos toda manhã</label>
          <div class="field" style="margin-top:12px"><label for="lo-kw">Temas</label><input id="lo-kw" type="text" value="${esc(v("lomadee_keywords"))}" placeholder="Ex.: air fryer, fone bluetooth, panela"><span class="hint">Até 8, separados por vírgula.</span></div>
          <div class="lo-numbers">
            <div class="field"><label for="lo-count">Posts na fila</label><input id="lo-count" type="number" min="1" max="12" value="${esc(v("lomadee_ready_count"))}"></div>
            <div class="field"><label for="lo-min">Desconto mín. (%)</label><input id="lo-min" type="number" min="0" max="90" value="${esc(v("lomadee_min_discount"))}"></div>
            <div class="field"><label for="lo-max">Preço até (R$)</label><input id="lo-max" type="text" inputmode="decimal" value="${esc(v("lomadee_max_price"))}" placeholder="Sem limite"></div>
          </div>
          <p class="small muted" style="margin:0 0 14px">Posts prontos que ninguém editou nem publicou saem da fila depois de 3 dias, porque o preço pode ter mudado.</p>
        </div>
        <div>
          <div class="field"><label for="lo-tpl">Modelo do texto</label>
            <textarea id="lo-tpl" rows="11">${esc(v("lomadee_template"))}</textarea>
            <div class="chips tpl-chips">${LOMADEE_FIELDS.map(([k, l]) => `<button type="button" class="chip-btn" data-field="${k}" data-target="#lo-tpl" title="${esc(l)}">{${k}}</button>`).join("")}</div>
            <span class="hint">Clique num campo para inserir. Linhas com um campo vazio somem do texto.</span></div>
          <div class="label" style="margin-bottom:6px">Exemplo</div>
          <div class="wa"><div class="wa-bubble" id="lo-prev"></div></div>
        </div>
      </div>
      <button class="btn" id="lo-save" style="margin-top:14px">${icon("check")}Salvar Lomadee</button>
    </section>
    <div class="grid-2 offer-config">
      <section class="card card-pad">
        <h2 style="margin-top:0">${smallIcon("bag")} API de afiliados da Shopee</h2>
        <p class="small muted" style="margin-top:0">Com a API, o painel busca produtos, preços e comissões e gera os links de afiliado sozinho.
          Solicite o acesso em <strong>affiliate.shopee.com.br → Open API</strong>; depois de aprovado, copie o App ID e a Senha.</p>
        <div class="field"><label for="sh-app">App ID</label><input id="sh-app" type="text" autocomplete="off" value="${esc(v("shopee_app_id"))}" ${env("shopee_app_id")}></div>
        <div class="field"><label for="sh-secret">Senha (Secret)</label><input id="sh-secret" type="password" autocomplete="new-password" value="${esc(v("shopee_secret"))}" placeholder="${s.shopee_secret?.isSet ? "" : "Cole a senha da API"}" ${env("shopee_secret")}>
          <span class="hint">Fica guardada só no servidor e aparece mascarada.</span></div>
        <div class="row">
          <button class="btn" id="sh-save">${icon("check")}Salvar</button>
          <button class="btn secondary" id="sh-test" ${status.shopee ? "" : "disabled"}>${icon("zap")}Testar conexão</button>
          <span class="small" id="sh-result"></span>
        </div>
        <hr>
        <h3 style="margin:0 0 6px">Rastreio das vendas</h3>
        <div class="field"><label for="sh-sub">Sub ID</label><input id="sh-sub" type="text" maxlength="40" value="${esc(v("shopee_sub_id"))}">
          <span class="hint">Identifica as vendas que vieram do painel nos relatórios da Shopee (só letras e números).</span></div>
        <label class="check"><input type="checkbox" id="sh-track" ${v("shopee_track_groups") === "1" ? "checked" : ""}> Gerar um link por grupo (o relatório da Shopee mostra qual grupo vendeu)</label>
      </section>
      <section class="card card-pad">
        <h2 style="margin-top:0">${smallIcon("edit")} Texto das ofertas da Shopee</h2>
        <div class="field"><label for="of-tpl">Modelo do texto</label>
          <textarea id="of-tpl" rows="8">${esc(v("offer_template"))}</textarea>
          <div class="chips tpl-chips">${TEMPLATE_FIELDS.map(([k, l]) => `<button type="button" class="chip-btn" data-field="${k}" data-target="#of-tpl" title="${esc(l)}">{${k}}</button>`).join("")}</div>
          <span class="hint">Clique num campo para inserir. Linhas com um campo vazio (ex.: produto sem desconto) somem do texto.</span></div>
        <div class="label" style="margin-bottom:6px">Exemplo</div>
        <div class="wa"><div class="wa-bubble" id="tpl-prev"></div></div>
        <div class="field" style="margin-top:14px"><label for="of-footer">Aviso no fim das ofertas</label>
          <textarea id="of-footer" rows="3">${esc(v("offer_footer"))}</textarea></div>
        <label class="check" style="margin-bottom:14px"><input type="checkbox" id="of-footer-on" ${v("offer_append_footer") === "1" ? "checked" : ""}> Adicionar o aviso em todas as ofertas (no lugar do rodapé dos grupos de vagas)</label>
        <div class="grid-2">
          <div class="field"><label for="of-img">Imagem padrão</label>
            <select id="of-img"><option value="photo" ${v("offer_image") !== "card" ? "selected" : ""}>Foto do produto</option><option value="card" ${v("offer_image") === "card" ? "selected" : ""}>Arte com preço</option></select></div>
          <div class="field"><label for="of-brand">Nome na arte</label><input id="of-brand" type="text" value="${esc(v("offer_brand_name"))}" placeholder="${esc(v("brand_name"))}"></div>
        </div>
        <button class="btn" id="of-cfg-save">${icon("check")}Salvar texto e imagem</button>
      </section>
    </div>
    <section class="card card-pad" style="margin-top:20px">
      <div class="row"><div style="flex:1;min-width:240px"><strong>Grupos de achadinhos:</strong> ${status.groups ? `${status.groups} grupo(s) recebem ofertas.` : "nenhum grupo marcado ainda."}
        <div class="small muted">Em Grupos do WhatsApp, cada grupo pode receber vagas, achadinhos ou os dois. Na publicação você também pode escolher qualquer grupo ativo.</div></div>
        <a class="btn secondary" href="#/grupos">${icon("groups")}Gerenciar grupos</a></div>
    </section>`;

  const f = (sel) => $(sel, box);
  let t;
  const preview = () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      try {
        const footer = f("#of-footer-on").checked ? f("#of-footer").value.trim() : "";
        await Promise.all([["shopee", "#of-tpl", "#tpl-prev"], ["lomadee", "#lo-tpl", "#lo-prev"]].map(async ([platform, input, out]) => {
          const { text } = await api("/offers/template-preview", { method: "POST", body: { platform, template: f(input).value } });
          f(out).innerHTML = `<div class="wa-text">${waFormat(footer ? `${text}\n\n${footer}` : text)}</div><div class="wa-time">agora</div>`;
        }));
      } catch {
        /* ignorado */
      }
    }, 250);
  };
  ["#of-tpl", "#lo-tpl", "#of-footer"].forEach((sel) => f(sel).addEventListener("input", preview));
  f("#of-footer-on").addEventListener("change", preview);
  $$("[data-field]", box).forEach((b) => (b.onclick = () => {
    const ta = f(b.dataset.target);
    const token = `{${b.dataset.field}}`;
    const start = ta.selectionStart ?? ta.value.length;
    ta.value = ta.value.slice(0, start) + token + ta.value.slice(ta.selectionEnd ?? start);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = start + token.length;
    preview();
  }));
  preview();

  const put = (body) => api("/settings", { method: "PUT", body }).then((r) => (state.settings = r));
  f("#lo-connect").onclick = (e) => {
    const key = f("#lo-key").value.trim();
    if (!key) return toast("O campo da chave está vazio. Cole a chave da Lomadee e tente de novo.", "error");
    return withBusy(e.currentTarget, async () => {
      await put({ lomadee_api_key: key });
      const found = await api("/lomadee/channels");
      toast(`Lomadee conectada: ${found.length} canal(is) na sua conta.`, "success");
      reload();
    }, "Conectando…");
  };
  f("#lo-save").onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      await put({
        lomadee_api_key: f("#lo-key").value,
        lomadee_channel_id: f("#lo-channel").value,
        lomadee_track_groups: f("#lo-track").checked ? "1" : "0",
        lomadee_auto: f("#lo-auto").checked ? "1" : "0",
        lomadee_keywords: f("#lo-kw").value,
        lomadee_ready_count: f("#lo-count").value,
        lomadee_min_discount: f("#lo-min").value,
        lomadee_max_price: f("#lo-max").value,
        lomadee_template: f("#lo-tpl").value,
      });
      offerState.ready = null;
      if (state.settings.lomadee_api_key?.isSet) toast("Configuração da Lomadee salva.", "success");
      else toast("Configuração salva, mas falta a chave da API: cole no campo e clique em Conectar.", "error");
      reload();
    });
  f("#sh-save").onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      await put({
        shopee_app_id: f("#sh-app").value,
        shopee_secret: f("#sh-secret").value,
        shopee_sub_id: f("#sh-sub").value,
        shopee_track_groups: f("#sh-track").checked ? "1" : "0",
      });
      toast("Configuração da Shopee salva.", "success");
      reload();
    });
  f("#sh-test").onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const out = f("#sh-result");
      try {
        const r = await api(`/shopee/search?${new URLSearchParams({ keyword: "fone", sort: "sales" })}`);
        out.style.color = "var(--ok)";
        out.textContent = `Conectado: ${r.items.length} produto(s) na busca de teste.`;
      } catch (err) {
        out.style.color = "var(--danger)";
        out.textContent = err.message;
      }
    }, "Testando…");
  f("#of-cfg-save").onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      await put({
        offer_template: f("#of-tpl").value,
        offer_footer: f("#of-footer").value,
        offer_append_footer: f("#of-footer-on").checked ? "1" : "0",
        offer_image: f("#of-img").value,
        offer_brand_name: f("#of-brand").value,
      });
      toast("Texto e imagem das ofertas salvos.", "success");
    });
}

async function renderGroups(view) {
  view.innerHTML = `
    <div class="toolbar">
      <p class="muted" style="margin:0;flex:1;min-width:240px">Grupos novos aparecem aqui sozinhos em até 30 minutos, ou na hora com Sincronizar. Escolha o que cada um recebe: <strong>vagas e posts</strong>, <strong>achadinhos</strong> ou os dois.</p>
      <button class="btn" id="sync" ${need("grupos.editar")}>${icon("refresh")}Sincronizar grupos</button>
    </div>
    <div class="card" id="glist"><div class="card-pad muted">Carregando…</div></div>`;
  const render = (groups) => {
    const box = $("#glist", view);
    if (!groups.length) {
      box.innerHTML = `<div class="empty">${icon("groups")}<h3>Nenhum grupo carregado</h3><p>Configure a Evolution API e clique em <strong>Sincronizar grupos</strong>.</p></div>`;
      return;
    }
    box.innerHTML = `<div class="list">${groups.map((g) => `
      <div class="list-item group-item">
        <div class="avatar">${esc((g.name || "?").trim().charAt(0).toUpperCase())}</div>
        <div class="grow"><div class="title">${esc(g.name)}</div><div class="small muted">${g.size ? `${fmtInt(g.size)} membros` : ""}<span class="group-id">${g.size ? " · " : ""}${esc(g.jid)}</span></div>
          ${g.enabled ? `<div class="src-tags">${g.tags ? g.tags.split(",").map((t) => tagChip(t)).join("") : `<span class="small muted">Vem desmarcado ao publicar</span>`}<button type="button" class="link-btn small" ${need("grupos.editar")} data-gtags="${esc(g.jid)}">${g.tags ? "Editar tags" : "Escolher tags"}</button></div>` : ""}</div>
        <button class="btn ghost sm" ${need("grupos.editar", "publicar")} data-test="${esc(g.jid)}" title="Enviar mensagem de teste">Testar</button>
        <div class="group-flags">
          <label class="flag" title="Recebe vagas e outros posts"><span>Vagas</span><span class="switch"><input type="checkbox" data-jid="${esc(g.jid)}" data-flag="enabled" ${g.enabled ? "checked" : ""} ${can("grupos.editar") ? "" : "disabled"}><span></span></span></label>
          <label class="flag" title="Recebe achadinhos (ofertas de afiliados)"><span>Achadinhos</span><span class="switch"><input type="checkbox" data-jid="${esc(g.jid)}" data-flag="offers_enabled" ${g.offers_enabled ? "checked" : ""} ${can("grupos.editar") ? "" : "disabled"}><span></span></span></label>
        </div>
      </div>`).join("")}</div>`;
    $$("[data-jid]", box).forEach((c) => (c.onchange = async () => {
      const offers = c.dataset.flag === "offers_enabled";
      try {
        await api(`/groups/${encodeURIComponent(c.dataset.jid)}`, { method: "PUT", body: { [c.dataset.flag]: c.checked } });
        if (!offers) render(await api("/groups"));
        toast(c.checked ? (offers ? "Grupo vai receber achadinhos." : "Grupo ativado para vagas e posts.") : offers ? "Grupo não recebe mais achadinhos." : "Grupo desativado para vagas e posts.", "success");
      } catch (err) {
        c.checked = !c.checked;
        toast(err.message, "error");
      }
    }));
    $$("[data-gtags]", box).forEach((b) => (b.onclick = async () => {
      const g = groups.find((x) => x.jid === b.dataset.gtags);
      const all = await api("/tags").catch(() => []);
      const names = await tagDialog({
        title: `Tags de ${g.name}`,
        intro: "Ao publicar, este grupo já vem marcado nas vagas que têm uma destas tags. Sem tags, vem sempre desmarcado.",
        initial: g.tags ? g.tags.split(",") : [],
        suggestions: all.map((t) => t.name),
      });
      if (!names) return;
      try {
        await api(`/groups/${encodeURIComponent(g.jid)}`, { method: "PUT", body: { tags: names } });
        toast("Tags do grupo salvas.", "success");
        render(await api("/groups"));
      } catch (err) {
        toast(err.message, "error");
      }
    }));
    $$("[data-test]", box).forEach((b) => (b.onclick = async () => {
      if (!(await confirmDialog({ title: "Mensagem de teste", message: "Uma mensagem curta de teste será enviada neste grupo. Continuar?", confirm: "Enviar teste" }))) return;
      withBusy(b, async () => {
        await api(`/groups/${encodeURIComponent(b.dataset.test)}/test`, { method: "POST" });
        toast("Mensagem de teste enviada!", "success");
      });
    }));
  };
  $("#sync", view).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const groups = await api("/groups/sync", { method: "POST" });
      render(groups);
      toast(`${groups.length} grupo(s) sincronizado(s).`, "success");
    }, "Sincronizando…");
  render(await api("/groups"));
}

// ------------------------------------------------------------------ configurações
async function renderSettings(view) {
  const s = await loadSettings(true);
  const input = (key, label, { type = "text", placeholder = "", hint = "" } = {}) => {
    const item = s[key];
    return `<div class="field"><label for="s-${key}">${label}</label>
      <input id="s-${key}" name="${key}" type="${type}" value="${esc(item.value)}" placeholder="${esc(placeholder)}" ${item.fromEnv ? "disabled" : ""} autocomplete="off">
      ${item.fromEnv ? '<span class="env-note">Definido por variável de ambiente no servidor.</span>' : hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
  };
  const modelInput = (type, key, label, hint) => `<div class="field"><label for="s-${key}">${label}</label>
      <div class="model-row"><input id="s-${key}" name="${key}" type="text" maxlength="100" value="${esc(s[key].value)}" ${s[key].fromEnv ? "disabled" : ""} data-model="${type}" autocomplete="off" autocapitalize="off" spellcheck="false">
        <button type="button" class="btn secondary sm" data-pick="${key}" ${s[key].fromEnv ? "disabled" : ""}>Escolher</button></div>
      <span class="hint">${hint}</span><span class="hint model-info" data-info="${key}"></span></div>`;
  view.innerHTML = `
    <form id="settings-form">
      <div class="settings-grid">
        <section class="card card-pad">
          <h2>Evolution API</h2>
          <p>Conexão com o WhatsApp usado para publicar nos grupos.</p>
          ${input("evolution_url", "URL da Evolution API", { type: "url", placeholder: "https://evolution.seudominio.com" })}
          ${input("evolution_api_key", "API Key", { type: "password", hint: "Chave global ou a chave da instância." })}
          <div class="grid-2">
            ${input("evolution_instance", "Nome da instância", { placeholder: "minha-instancia" })}
            <div class="field"><label for="s-evolution_version">Versão</label>
              <select id="s-evolution_version" name="evolution_version" ${s.evolution_version.fromEnv ? "disabled" : ""}>
                <option value="v2" ${s.evolution_version.value === "v2" ? "selected" : ""}>v2 (recomendada)</option>
                <option value="v1" ${s.evolution_version.value === "v1" ? "selected" : ""}>v1</option>
              </select></div>
          </div>
          <div class="row"><button type="button" class="btn secondary sm" id="test-evo">${icon("zap")}Testar conexão</button><span class="small" id="evo-result"></span></div>
        </section>

        <section class="card card-pad">
          <h2>Avisos do WhatsApp</h2>
          <p>Se o número for desconectado e pareado de novo, as mensagens podem aparecer como “Aguardando mensagem” no grupo. O aviso chega no número abaixo assim que ele voltar a conectar.</p>
          ${input("alert_whatsapp", "Número que recebe os avisos", { type: "tel", placeholder: "67 99999-0000", hint: "Com DDD. Deixe vazio para desligar os avisos." })}
          <div class="row"><button type="button" class="btn secondary sm" id="test-alert" ${s.alert_whatsapp.isSet ? "" : "disabled"}>${icon("send")}Enviar teste</button><span class="small muted" id="alert-status"></span></div>
        </section>

        <section class="card card-pad">
          <h2>Inteligência artificial</h2>
          <p>Usada para gerar o texto a partir da imagem e a arte a partir do texto.</p>
          <div class="field"><label for="s-ai_provider">De onde vem a IA</label>
            <select id="s-ai_provider" name="ai_provider" ${s.ai_provider.fromEnv ? "disabled" : ""}>
              <option value="openrouter" ${s.ai_provider.value !== "direct" ? "selected" : ""}>OpenRouter (uma chave para tudo)</option>
              <option value="direct" ${s.ai_provider.value === "direct" ? "selected" : ""}>Chaves separadas (Anthropic e OpenAI)</option>
            </select></div>
          <div data-ai="openrouter">
            ${s.openrouter_api_key.isSet ? "" : `<div class="notice warn small">Falta a chave da OpenRouter.${s.ai_provider.effective === "direct" ? " Até você salvar a chave, o sistema continua usando o Claude." : " Sem ela, a IA não funciona."}</div>`}
            ${input("openrouter_api_key", "Chave da OpenRouter", { type: "password", hint: 'Crie em <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener">openrouter.ai/settings/keys</a> e adicione créditos na conta.' })}
            ${modelInput("text", "openrouter_text_model", "Modelo de texto", "Escreve os textos e lê as imagens das vagas.")}
            ${modelInput("image", "openrouter_image_model", "Modelo de imagem", "Faz as ilustrações e a restauração. Cada modelo de arte pode usar outro.")}
            ${modelInput("text", "openrouter_svg_model", "Modelo das artes em SVG (opcional)", "Vazio: o mesmo dos textos. Um modelo mais forte desenha melhor.")}
            <div class="row" style="margin-bottom:16px"><button type="button" class="btn secondary sm" id="test-ai" ${s.openrouter_api_key.isSet ? "" : "disabled"}>${icon("zap")}Testar IA</button><span class="small" id="ai-result"></span></div>
          </div>
          <div data-ai="direct">
            ${input("anthropic_api_key", "Chave da Anthropic (Claude)", { type: "password", hint: 'Textos e leitura de imagens. Crie em <a href="https://console.anthropic.com" target="_blank" rel="noopener">console.anthropic.com</a>.' })}
            ${input("openai_api_key", "Chave da OpenAI (opcional)", { type: "password", hint: "Ilustração e restauração de imagens (gpt-image-1)." })}
          </div>
          <div class="field"><label for="s-image_provider">Gerador de imagem padrão</label>
            <select id="s-image_provider" name="image_provider" ${s.image_provider.fromEnv ? "disabled" : ""}>
              <option value="card" ${s.image_provider.value === "card" ? "selected" : ""}>Arte padrão da marca (textos sempre corretos)</option>
              <option value="openai" ${s.image_provider.value === "openai" ? "selected" : ""}>Ilustração com IA</option>
            </select></div>
        </section>

        <section class="card card-pad">
          <h2>Marca e mensagens</h2>
          <p>Aparência das artes geradas e rodapé das publicações.</p>
          ${input("brand_name", "Nome exibido nas artes")}
          <div class="field"><label for="s-brand_color">Cor principal das artes</label>
            <div class="row"><input type="color" id="color-pick" value="${esc(s.brand_color.value)}"><input id="s-brand_color" name="brand_color" type="text" value="${esc(s.brand_color.value)}" style="max-width:140px"></div></div>
          <div class="field"><label for="s-message_footer">Rodapé das mensagens</label>
            <textarea id="s-message_footer" name="message_footer" rows="3">${esc(s.message_footer.value)}</textarea></div>
          <label class="check"><input type="checkbox" id="s-append_footer" ${s.append_footer.value === "1" ? "checked" : ""}> Adicionar o rodapé automaticamente nas vagas</label>
          <p class="small muted" style="margin:4px 0 0 26px">Vale só para as vagas. Outros posts vão sem rodapé, e os achadinhos usam o aviso próprio.</p>
        </section>
      </div>
      <div class="row" style="margin-top:20px;justify-content:flex-end"><button class="btn" type="submit">${icon("check")}Salvar configurações</button></div>
    </form>`;

  $("#color-pick", view).oninput = (e) => ($("#s-brand_color", view).value = e.target.value);
  $("#s-brand_color", view).oninput = (e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && ($("#color-pick", view).value = e.target.value);

  $("#settings-form", view).onsubmit = (e) => {
    e.preventDefault();
    const body = {};
    $$("input[name], select[name], textarea[name]", e.target).forEach((i) => !i.disabled && (body[i.name] = i.value));
    body.append_footer = $("#s-append_footer", view).checked ? "1" : "0";
    withBusy(e.submitter, async () => {
      state.settings = await api("/settings", { method: "PUT", body });
      toast("Configurações salvas.", "success");
      refreshStatus();
      renderSettings(view);
    });
  };
  const providerSelect = $("#s-ai_provider", view);
  const syncProvider = () => $$("[data-ai]", view).forEach((box) => (box.hidden = box.dataset.ai !== providerSelect.value));
  providerSelect.onchange = syncProvider;
  syncProvider();
  loadModels().then((lists) => {
    $$("[data-model]", view).forEach((i) => {
      const sync = () => showModelInfo($(`[data-info="${i.name}"]`, view), lists[i.dataset.model], i.value.trim());
      i.oninput = sync;
      sync();
    });
  });
  $$("[data-pick]", view).forEach((b) => (b.onclick = () => pickModel($(`#s-${b.dataset.pick}`, view))));
  $("#test-ai", view).onclick = (e) => {
    const out = $("#ai-result", view);
    const changed = $$("[data-ai=openrouter] input", view).some((i) => !i.disabled && i.value !== s[i.name].value);
    if (changed || providerSelect.value !== s.ai_provider.value) {
      out.style.color = "var(--warn)";
      out.textContent = "Salve as configurações antes de testar.";
      return;
    }
    out.textContent = "";
    withBusy(e.currentTarget, async () => {
      try {
        const r = await api("/ai/test", { method: "POST" });
        out.style.color = "var(--ok)";
        out.textContent = `Funcionando com ${r.model} ✓${r.limitRemaining == null ? "" : ` · limite restante da chave: ${fmtUsd(r.limitRemaining, 2)}`}`;
      } catch (err) {
        out.style.color = "var(--danger)";
        out.textContent = err.message;
      }
    }, "Testando…");
  };
  $("#test-evo", view).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const r = await api("/evolution/status");
      const out = $("#evo-result", view);
      out.style.color = r.ok ? "var(--ok)" : "var(--danger)";
      out.textContent = r.ok ? "Conectado ✓" : r.error || `Estado da instância: ${r.state}. Salve as configurações antes de testar.`;
      refreshStatus();
    });
  $("#test-alert", view).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      await api("/evolution/watchdog/test", { method: "POST" });
      toast("Teste enviado. Confira o WhatsApp do número dos avisos.", "success");
    });
  api("/evolution/watchdog").then((w) => {
    const out = $("#alert-status", view);
    if (!out) return;
    out.textContent = !w.active ? "Avisos desligados."
      : w.error ? `Problema na verificação: ${w.error}`
      : !w.checkedAt ? "Primeira verificação em até 30 segundos."
      : w.pending ? (w.state === "open" ? "Novo pareamento detectado: enviando os avisos." : "Número desconectado: o aviso sai quando ele voltar a conectar.")
      : w.sameNumber ? "Este é o mesmo número que publica. Prefira outro número."
      : `Ativo. Última verificação: ${fmtDate(w.checkedAt)}.`;
  }).catch(() => {});
}

// ------------------------------------------------------------------ instagram
const IG_STATUS = {
  imported: ["Importada", "ok"],
  imported_dup: ["Importada · possível duplicata", "warn"],
  duplicate: ["Duplicada (ignorada)", ""],
  no_image: ["Sem imagem", "warn"],
  error: ["Erro", "danger"],
};

const igState = { tab: "publish" };

async function renderInstagram(view) {
  const [data, s] = await Promise.all([api("/instagram"), loadSettings(true)]);
  view.innerHTML = `
    <div class="toolbar">
      <div class="tabs page-tabs">
        <button data-igtab="publish" class="${igState.tab === "publish" ? "active" : ""}">${smallIcon("send")} Publicar no Instagram</button>
        <button data-igtab="import" class="${igState.tab === "import" ? "active" : ""}">${smallIcon("library")} Importar vagas do feed</button>
      </div>
    </div>
    <div id="ig-tab"></div>`;
  showActiveTab(view);
  $$("[data-igtab]", view).forEach((b) => (b.onclick = () => {
    igState.tab = b.dataset.igtab;
    renderInstagram(view);
  }));
  const box = $("#ig-tab", view);
  if (igState.tab === "publish") return renderIgPublish(box, data, s, () => renderInstagram(view));
  return renderIgImport(box, data, s, () => renderInstagram(view));
}

const AUTO_INTERVALS = [[15, "15 min"], [30, "30 min"], [60, "1 hora"], [120, "2 horas"], [180, "3 horas"], [240, "4 horas"], [360, "6 horas"]];
const autoTags = (a) => String(a.auto_tags || "").split(",").filter(Boolean);
const autoSummary = (a) =>
  a.auto_enabled
    ? `Automação ligada: ${a.auto_formats.split(",").map((f) => IG_FORMATS[f]).filter(Boolean).join(" + ")} · a cada ${AUTO_INTERVALS.find(([v]) => v === a.auto_interval_min)?.[1] || `${a.auto_interval_min} min`} · das ${a.auto_start} às ${a.auto_end} · ${a.auto_scope === "tags" ? `só vagas com a tag ${autoTags(a).join(" ou ")}` : "todas as vagas"}`
    : "Automação desligada";

async function renderIgPublish(view, data, s, reload) {
  const reelOptions = [["5", "5 segundos"], ["8", "8 segundos"], ["10", "10 segundos"], ["15", "15 segundos"]];
  view.innerHTML = `
    ${!data.hasToken ? `<div class="notice warn"><strong>Conexão com a Meta pendente.</strong> Cole o token na aba <button class="link-btn" data-goto="import">Importar vagas do feed</button> (o mesmo token serve para publicar, com a permissão <code>instagram_content_publish</code>).</div>` : ""}
    <div class="ig-grid">
      <section class="card">
        <div class="card-pad" style="padding-bottom:10px">
          <div class="section-title" style="margin-bottom:6px"><h2>Contas para publicar</h2>
            <button class="btn secondary sm" ${need("instagram.editar")} id="acc-sync" ${data.hasToken ? "" : "disabled"}>${icon("refresh")}Atualizar contas</button></div>
          <p class="muted small" style="margin:0 0 6px">Contas profissionais do Instagram ligadas às Páginas do seu token. Ative as que podem receber publicações; elas aparecem no botão <strong>Publicar</strong> de vagas e posts, com Feed, Story e Reels.</p>
        </div>
        <div class="list">${data.accounts.length ? data.accounts.map((a) => `
          <div class="list-item acc-item">
            ${a.picture_url ? `<img class="avatar" src="${esc(a.picture_url)}" alt="">` : `<div class="avatar ig">${icon("instagram")}</div>`}
            <div class="grow">
              <div class="title"><a href="https://instagram.com/${esc(a.username)}" target="_blank" rel="noopener">@${esc(a.username)}</a>${a.page_name ? ` <span class="muted small" style="font-weight:500" title="Página do Facebook ligada">· ${esc(a.page_name)}</span>` : ""}</div>
              <div class="small ${a.auto_enabled ? "" : "muted"}">${smallIcon("bolt")} ${esc(autoSummary(a))}</div>
              <div class="small muted" data-quota-out="${esc(a.id)}"></div>
            </div>
            <button class="btn ghost sm" data-quota="${esc(a.id)}" title="Ver o limite de publicações (100 a cada 24h)">Limite</button>
            <button class="btn secondary sm" ${need("instagram.editar")} data-auto="${esc(a.id)}">${icon("bolt")}Automação</button>
            <label class="switch" title="Disponível para publicação"><input type="checkbox" data-acc="${esc(a.id)}" ${a.enabled ? "checked" : ""} ${can("instagram.editar") ? "" : "disabled"}><span></span></label>
          </div>`).join("") : `<div class="empty" style="padding:28px">${icon("instagram")}<h3>Nenhuma conta carregada</h3><p>Salve o token da Meta e clique em <strong>Atualizar contas</strong>. A conta precisa ser Comercial ou Criador e estar ligada a uma Página do Facebook.</p></div>`}</div>
      </section>

      <section class="card card-pad" ${need("configuracoes.editar")}>
        <h2 style="font-size:16px;margin-bottom:4px">Configurações de publicação</h2>
        <p class="muted small" style="margin:0 0 14px">A Meta baixa as imagens e vídeos direto deste sistema, por isso ele precisa de um endereço público com https.</p>
        <form id="pub-settings">
          <div class="field"><label for="ig-public_url">Endereço público do sistema</label>
            <div class="row"><input id="ig-public_url" name="public_url" type="url" value="${esc(s.public_url.value)}" placeholder="https://painel.seudominio.com" style="flex:1" ${s.public_url.fromEnv ? "disabled" : ""}>
            <button type="button" class="btn secondary sm" id="test-url">Testar</button></div>
            <span class="hint" id="url-out">${s.public_url.fromEnv ? "Definido por variável de ambiente no servidor." : "Preenchido automaticamente no primeiro acesso pelo domínio."}</span></div>
          <div class="field"><label for="ig-ig_footer">Rodapé das legendas do Instagram</label>
            <textarea id="ig-ig_footer" name="ig_footer" rows="4">${esc(s.ig_footer.value)}</textarea>
            <span class="hint">Use para hashtags e chamadas (links não são clicáveis nas legendas).</span></div>
          <label class="check" style="margin-bottom:14px"><input type="checkbox" id="ig-ig_append_footer" ${s.ig_append_footer.value === "1" ? "checked" : ""}> Adicionar o rodapé no feed e nos reels das vagas</label>
          <p class="small muted" style="margin:-8px 0 14px 26px">Outros posts vão sem rodapé, e os achadinhos usam o aviso próprio.</p>
          <div class="field"><label for="ig-reel_seconds">Duração do Reels gerado a partir da imagem</label>
            <select id="ig-reel_seconds" name="reel_seconds">${reelOptions.map(([v, l]) => `<option value="${v}" ${String(s.reel_seconds.value) === v ? "selected" : ""}>${l}</option>`).join("")}</select>
            <span class="hint">O vídeo é vertical (1080×1920) com um zoom suave na arte. Stories usam a arte inteira sobre um fundo desfocado.</span></div>
          <button class="btn" type="submit">${icon("check")}Salvar</button>
        </form>
        <details class="help">
          <summary>Permissões para publicar</summary>
          <ol>
            <li>Gere o token com <code>instagram_basic</code>, <code>instagram_content_publish</code>, <code>pages_show_list</code>, <code>pages_read_engagement</code> e <code>business_management</code> (as permissões da importação continuam valendo).</li>
            <li>A conta precisa ser <strong>Comercial ou Criador</strong> e estar ligada a uma Página do Facebook.</li>
            <li>A Meta limita a <strong>100 publicações por conta a cada 24 horas</strong> (feed, reels e stories somados).</li>
          </ol>
        </details>
      </section>
    </div>`;

  $("[data-goto]", view)?.addEventListener("click", () => {
    igState.tab = "import";
    reload();
  });
  $("#acc-sync", view).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const list = await api("/instagram/accounts/sync", { method: "POST" });
      toast(`${list.length} conta(s) encontrada(s).`, "success");
      reload();
    }, "Buscando…");
  $$("[data-acc]", view).forEach((c) => (c.onchange = async () => {
    try {
      await api(`/instagram/accounts/${c.dataset.acc}`, { method: "PUT", body: { enabled: c.checked } });
      toast(c.checked ? "Conta disponível para publicação." : "Conta desativada para publicação.", "success");
    } catch (err) {
      c.checked = !c.checked;
      toast(err.message, "error");
    }
  }));
  $$("[data-quota]", view).forEach((b) => (b.onclick = () =>
    withBusy(b, async () => {
      const q = await api(`/instagram/accounts/${b.dataset.quota}/quota`);
      $(`[data-quota-out="${b.dataset.quota}"]`, view).textContent = `Limite da Meta: ${q.used ?? "?"} de ${q.total} publicações usadas nas últimas 24 horas.`;
    })));
  $$("[data-auto]", view).forEach((b) => (b.onclick = () => openAutomation(data.accounts.find((a) => a.id === b.dataset.auto), data.tags.map((t) => t.name), reload)));
  $("#test-url", view).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const input = $("#ig-public_url", view);
      if (!input.disabled) state.settings = await api("/settings", { method: "PUT", body: { public_url: input.value } });
      const r = await api("/instagram/public-url/test", { method: "POST" });
      const out = $("#url-out", view);
      out.style.color = r.ok ? "var(--ok)" : "var(--danger)";
      out.textContent = r.ok ? "Endereço acessível ✓" : r.error;
    });
  $("#pub-settings", view).onsubmit = (e) => {
    e.preventDefault();
    const body = {};
    $$("input[name], select[name], textarea[name]", e.target).forEach((i) => !i.disabled && (body[i.name] = i.value));
    body.ig_append_footer = $("#ig-ig_append_footer", view).checked ? "1" : "0";
    withBusy(e.submitter, async () => {
      state.settings = await api("/settings", { method: "PUT", body });
      toast("Configurações de publicação salvas.", "success");
    });
  };
}

function openAutomation(account, tagNames, onDone) {
  const formats = new Set(account.auto_formats.split(","));
  let tags = autoTags(account);
  const m = openModal(
    `<div class="modal-head"><h2>Automação · @${esc(account.username)}</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
     <div class="modal-body">
       <label class="check" style="margin-bottom:6px;font-weight:600"><input type="checkbox" id="au-on" ${account.auto_enabled ? "checked" : ""}> Publicar automaticamente as vagas aprovadas</label>
       <p class="small muted" style="margin:0 0 16px">A vaga entra na fila desta conta na hora em que fica <strong>Aprovada</strong> (com imagem). Os horários respeitam o intervalo e a janela abaixo, e as publicações aparecem em Agendamentos, onde dá para mudar a data ou cancelar.</p>
       <div class="label" style="margin-bottom:8px">Quais vagas</div>
       <label class="check" style="margin-bottom:6px"><input type="radio" name="au-scope" value="all" ${account.auto_scope === "tags" ? "" : "checked"}> Todas as vagas aprovadas</label>
       <label class="check" style="margin-bottom:6px"><input type="radio" name="au-scope" value="tags" ${account.auto_scope === "tags" ? "checked" : ""}> Só as vagas com estas tags</label>
       <div id="au-tags-box" style="margin-left:26px">
         <div class="src-tags" id="au-tags"></div>
         <p class="small muted" style="margin:6px 0 0">Basta uma tag em comum, da própria vaga ou do perfil de origem. “Ponta Porã” também vale para “Ponta Porã/MS”. Coloque a tag antes de aprovar: vagas sem a tag não entram nesta conta.</p>
       </div>
       <div class="label" style="margin:16px 0 8px">Formatos</div>
       <div class="chips" style="margin-bottom:16px">${Object.entries(IG_FORMATS).map(([f, l]) => `<label class="chip"><input type="checkbox" data-af="${f}" ${formats.has(f) ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
       <div class="grid-3">
         <div class="field"><label for="au-int">Intervalo mínimo</label>
           <select id="au-int">${AUTO_INTERVALS.map(([v, l]) => `<option value="${v}" ${account.auto_interval_min === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
         <div class="field"><label for="au-start">Das</label><input type="time" id="au-start" value="${esc(account.auto_start)}"></div>
         <div class="field"><label for="au-end">Até</label><input type="time" id="au-end" value="${esc(account.auto_end)}"></div>
       </div>
       <p class="small muted" style="margin:0">Fora da janela, a publicação vai para o próximo horário de início. Lembre do limite da Meta: 100 publicações por conta a cada 24 horas.</p>
     </div>
     <div class="modal-foot">
       <button class="btn secondary" data-close>Cancelar</button>
       <button class="btn" id="au-save">${icon("check")}Salvar automação</button>
     </div>`,
    { narrow: true }
  );
  const scope = () => $("[name=au-scope]:checked", m.el).value;
  function drawTags() {
    $("#au-tags-box", m.el).hidden = scope() !== "tags";
    $("#au-tags", m.el).innerHTML = `${tags.map((t) => tagChip(t)).join("")}<button type="button" class="link-btn small" id="au-tags-edit">${tags.length ? "Editar tags" : "Escolher tags"}</button>`;
    $("#au-tags-edit", m.el).onclick = async () => {
      const names = await tagDialog({
        title: `Tags para @${account.username}`,
        intro: "Só as vagas aprovadas com uma destas tags entram na fila desta conta.",
        initial: tags,
        suggestions: tagNames,
        confirm: "Usar tags",
      });
      if (!names) return;
      tags = names;
      drawTags();
    };
  }
  $$("[name=au-scope]", m.el).forEach((r) => (r.onchange = drawTags));
  drawTags();
  $("#au-save", m.el).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const saved = await api(`/instagram/accounts/${account.id}`, {
        method: "PUT",
        body: {
          auto_enabled: $("#au-on", m.el).checked,
          auto_scope: scope(),
          auto_tags: tags.join(","),
          auto_formats: $$("[data-af]:checked", m.el).map((c) => c.dataset.af),
          auto_interval_min: Number($("#au-int", m.el).value),
          auto_start: $("#au-start", m.el).value,
          auto_end: $("#au-end", m.el).value,
        },
      });
      m.close(true);
      toast(saved.auto_enabled ? `Automação ligada. Próximo horário livre: ${fmtDate(saved.next_slot)}.` : "Automação desligada.", "success");
      onDone?.();
    });
}

let igTagFilter = ""; // filtro de tag da lista de perfis (persiste entre recarregamentos da tela)

async function renderIgImport(view, data, s, reload) {
  const field = (key, label, { type = "text", placeholder = "", hint = "" } = {}) => {
    const item = s[key];
    return `<div class="field"><label for="ig-${key}">${label}</label>
      <input id="ig-${key}" name="${key}" type="${type}" value="${esc(item.value)}" placeholder="${esc(placeholder)}" ${item.fromEnv ? "disabled" : ""} autocomplete="off">
      ${item.fromEnv ? '<span class="env-note">Definido por variável de ambiente no servidor.</span>' : hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
  };
  const sel = (key, options) =>
    `<select id="ig-${key}" name="${key}">${options.map(([v, l]) => `<option value="${v}" ${String(s[key].value) === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;

  view.innerHTML = `
    ${!data.configured ? `<div class="notice warn"><strong>Conexão com a Meta pendente.</strong> Preencha o token e o ID da sua conta comercial em <strong>Conexão com a Meta</strong> para começar a importar.</div>` : ""}
    <div class="ig-grid">
      <section class="card">
        <div class="card-pad" style="padding-bottom:10px">
          <div class="section-title" style="margin-bottom:6px"><h2>Perfis acompanhados</h2>
            <button class="btn secondary sm" ${need("instagram.editar")} id="sync-all" ${data.configured && data.sources.length ? "" : "disabled"}>${icon("refresh")}Sincronizar todos</button></div>
          <p class="muted small" style="margin:0 0 14px">Publicações novas do feed destes perfis entram na biblioteca em <strong>Para revisar</strong>, a cada ${data.status.intervalMinutes} minutos. O mesmo post nunca entra duas vezes; legendas idênticas são ignoradas e artes muito parecidas entram com aviso de possível duplicata.</p>
          <form id="add-source" class="row" ${need("instagram.editar")}>
            <input type="text" name="username" placeholder="@perfil ou link do Instagram" style="flex:1;min-width:180px" required>
            <input type="text" name="tags" placeholder="Tags (opcional, ex.: CG)" list="tag-names" style="width:190px" autocomplete="off">
            <datalist id="tag-names">${data.tags.map((t) => `<option value="${esc(t.name)}">`).join("")}</datalist>
            <button class="btn" type="submit">${icon("plus")}Adicionar</button>
          </form>
          ${data.sources.length ? `
          <div class="tag-filter" id="src-filter">
            <span class="small muted">Mostrar:</span>
            <button type="button" class="tag-chip pick ${igTagFilter === "" ? "on" : ""}" data-sfilter="">Todos <b>${data.sources.length}</b></button>
            ${data.tags.map((t) => `<button type="button" class="tag-chip pick ${igTagFilter === String(t.id) ? "on" : ""}" data-sfilter="${t.id}">${icon("tag")}${esc(t.name)} <b>${t.sources}</b></button>`).join("")}
            ${data.tags.length ? `<button type="button" class="tag-chip pick ${igTagFilter === "none" ? "on" : ""}" data-sfilter="none">Sem tag <b>${data.sources.filter((x) => !x.tags.length).length}</b></button>` : ""}
          </div>
          <div class="bulk-bar" ${need("instagram.editar")} id="bulk-bar" hidden>
            <label class="check"><input type="checkbox" id="sel-all"> <span id="sel-count">0 selecionado(s)</span></label>
            <div class="row" style="gap:6px;margin-left:auto">
              <button type="button" class="btn sm" id="bulk-add">${icon("tag")}Adicionar tag</button>
              <button type="button" class="btn secondary sm" id="bulk-remove" ${data.tags.length ? "" : "disabled"}>Remover tag</button>
              <button type="button" class="btn ghost sm" id="bulk-clear">Limpar seleção</button>
            </div>
          </div>` : ""}
        </div>
        <div class="list" id="sources">${data.sources.length ? data.sources.map((src) => `
          <div class="list-item src-item" data-src-row="${src.id}" data-src-tags="${src.tags.map((t) => t.id).join(",")}">
            <input type="checkbox" class="src-sel" ${need("instagram.editar")} data-select="${src.id}" aria-label="Selecionar @${esc(src.username)}" title="Selecionar para aplicar tags em vários perfis">
            <div class="avatar ig">${icon("instagram")}</div>
            <div class="grow">
              <div class="title"><a href="https://instagram.com/${esc(src.username)}" target="_blank" rel="noopener">@${esc(src.username)}</a>${src.name ? ` <span class="muted small" style="font-weight:500">${esc(src.name)}</span>` : ""}</div>
              <div class="small muted">${src.last_sync_at ? `Sincronizado ${esc(fmtRelative(src.last_sync_at))}` : "Ainda não sincronizado"} · ${src.imported} importada(s)${src.duplicates ? ` · ${src.duplicates} duplicada(s) ignorada(s)` : ""}</div>
              <div class="src-tags">${src.tags.map((t) => tagChip(t)).join("")}<button type="button" class="link-btn small" ${need("instagram.editar")} data-tags="${src.id}">${src.tags.length ? "Editar tags" : `${icon("plus").replace("<svg", '<svg width="12" height="12"')}Adicionar tag`}</button></div>
              ${src.last_error ? `<div class="target-error">${esc(src.last_error)}</div>` : ""}
            </div>
            <button class="btn ghost sm" ${need("instagram.editar")} data-sync="${src.id}" title="Sincronizar agora" ${data.configured ? "" : "disabled"}>${icon("refresh")}</button>
            <label class="switch" title="Importação ativa"><input type="checkbox" data-toggle="${src.id}" ${src.enabled ? "checked" : ""} ${can("instagram.editar") ? "" : "disabled"}><span></span></label>
            <button class="btn ghost sm" ${need("instagram.editar", "excluir")} data-remove="${src.id}" data-name="${esc(src.username)}" title="Remover">${icon("trash")}</button>
          </div>`).join("") : `<div class="empty" style="padding:28px">${icon("instagram")}<h3>Nenhum perfil cadastrado</h3><p>Adicione os @ das páginas de vagas que você quer acompanhar. Elas precisam ser contas Comerciais ou de Criador.</p></div>`}</div>
      </section>

      <section class="card card-pad" ${need("configuracoes.editar")}>
        <h2 style="font-size:16px;margin-bottom:4px">Conexão com a Meta</h2>
        <p class="muted small" style="margin:0 0 14px">A leitura usa a API oficial (Business Discovery) através da <strong>sua</strong> conta comercial do Instagram.</p>
        <form id="ig-settings">
          ${field("meta_access_token", "Token de acesso da Meta", { type: "password", hint: "Permissões: instagram_basic, instagram_manage_insights, pages_show_list, pages_read_engagement e business_management (+ ads_read se a Página estiver num portfólio empresarial)." })}
          <div class="field"><label for="ig-ig_business_id">ID da sua conta comercial do Instagram</label>
            <div class="row"><input id="ig-ig_business_id" name="ig_business_id" type="text" value="${esc(s.ig_business_id.value)}" placeholder="17841400000000000" style="flex:1" ${s.ig_business_id.fromEnv ? "disabled" : ""}>
            <button type="button" class="btn secondary sm" id="detect">Detectar</button></div>
            <span class="hint" id="detect-out">Salve o token e clique em Detectar para preencher automaticamente.</span></div>
          <div class="grid-2">
            <div class="field"><label for="ig-ig_poll_minutes">Verificar a cada</label>${sel("ig_poll_minutes", [["10", "10 minutos"], ["15", "15 minutos"], ["30", "30 minutos"], ["60", "1 hora"], ["180", "3 horas"]])}</div>
            <div class="field"><label for="ig-ig_initial_days">Ao adicionar um perfil, importar</label>${sel("ig_initial_days", [["0", "só posts novos"], ["1", "posts do último dia"], ["3", "últimos 3 dias"], ["7", "últimos 7 dias"], ["30", "últimos 30 dias"]])}</div>
          </div>
          <label class="check" style="margin-bottom:14px"><input type="checkbox" id="ig-ig_auto_enhance" ${s.ig_auto_enhance.value === "1" ? "checked" : ""}> Melhorar automaticamente imagens pequenas (menos de 1000px) ao importar</label>
          ${field("graph_version", "Versão da Graph API", { hint: "Normalmente não precisa mudar." })}
          <button class="btn" type="submit">${icon("check")}Salvar conexão</button>
        </form>
        <details class="help">
          <summary>Como gerar o token</summary>
          <ol>
            <li>Sua conta do Instagram precisa ser <strong>Comercial ou Criador</strong> e estar ligada a uma <strong>Página do Facebook</strong>.</li>
            <li>Em <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com</a>, crie um app do tipo <em>Empresa</em> e adicione o produto <em>Instagram</em> (API com login do Facebook).</li>
            <li>No <em>Explorador da Graph API</em>, gere um token de usuário com <code>instagram_basic</code>, <code>instagram_manage_insights</code>, <code>pages_show_list</code>, <code>pages_read_engagement</code> e <code>business_management</code>. Se a sua Página estiver em um portfólio empresarial (Gerenciador de Negócios), inclua também <code>ads_read</code>.</li>
            <li>Para o token não expirar, crie um <strong>Usuário do sistema</strong> no Gerenciador de Negócios e gere o token por ele (tokens comuns duram até 60 dias).</li>
            <li>Cole o token aqui, salve e clique em <strong>Detectar</strong>.</li>
          </ol>
        </details>
      </section>
    </div>

    <section class="card" style="margin-top:20px">
      <div class="card-pad" style="padding-bottom:6px"><h2 style="font-size:16px">Atividade recente</h2></div>
      <div class="list" id="activity"><div class="card-pad muted small">Carregando…</div></div>
    </section>`;


  $("#add-source", view).onsubmit = (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    const username = form.get("username");
    const tags = String(form.get("tags") || "");
    withBusy(e.submitter, async () => {
      const src = await api("/instagram/sources", { method: "POST", body: { username, tags } });
      toast(`@${src.username} adicionado.`, "success");
      if (data.configured) {
        toast("Buscando as publicações recentes…");
        const r = await api(`/instagram/sources/${src.id}/sync`, { method: "POST" }).catch((err) => toast(err.message, "error"));
        if (r) toast(`${r.imported} vaga(s) importada(s) para revisão.`, "success");
        refreshReviewBadge();
      }
      reload();
    }, "Verificando…");
  };

  $$("[data-sync]", view).forEach((b) => (b.onclick = () =>
    withBusy(b, async () => {
      const r = await api(`/instagram/sources/${b.dataset.sync}/sync`, { method: "POST" });
      toast(`${r.imported} nova(s)${r.duplicate ? `, ${r.duplicate} duplicada(s) ignorada(s)` : ""}${r.errors ? `, ${r.errors} com erro` : ""}.`, r.errors ? "error" : "success");
      refreshReviewBadge();
    }).finally(() => reload())));

  $$("[data-toggle]", view).forEach((c) => (c.onchange = async () => {
    try {
      await api(`/instagram/sources/${c.dataset.toggle}`, { method: "PUT", body: { enabled: c.checked } });
      toast(c.checked ? "Importação ativada." : "Importação pausada.", "success");
    } catch (err) {
      c.checked = !c.checked;
      toast(err.message, "error");
    }
  }));

  $$("[data-remove]", view).forEach((b) => (b.onclick = async () => {
    if (!(await confirmDialog({ title: "Remover perfil", message: `@${b.dataset.name} deixará de ser acompanhado. As vagas já importadas continuam na biblioteca.`, confirm: "Remover", danger: true }))) return;
    withBusy(b, async () => {
      await api(`/instagram/sources/${b.dataset.remove}`, { method: "DELETE" });
      toast("Perfil removido.", "success");
      reload();
    });
  }));

  // --- Tags: filtro, edição por perfil e em lote ---
  const tagNames = data.tags.map((t) => t.name);
  const rows = () => $$("[data-src-row]", view);
  const visibleRows = () => rows().filter((r) => !r.hidden);
  function applySourceFilter() {
    for (const r of rows()) {
      const ids = r.dataset.srcTags ? r.dataset.srcTags.split(",") : [];
      r.hidden = igTagFilter === "" ? false : igTagFilter === "none" ? ids.length > 0 : !ids.includes(igTagFilter);
      if (r.hidden) $(".src-sel", r).checked = false;
    }
    updateBulk();
  }
  const selectedIds = () => $$(".src-sel:checked", view).map((c) => Number(c.dataset.select));
  function updateBulk() {
    const bar = $("#bulk-bar", view);
    if (!bar) return;
    const n = selectedIds().length;
    const visible = visibleRows().length;
    bar.hidden = n === 0;
    $("#sel-count", view).textContent = `${n} selecionado(s)`;
    const all = $("#sel-all", view);
    all.checked = n > 0 && n === visible;
    all.indeterminate = n > 0 && n < visible;
    for (const r of rows()) r.classList.toggle("selected", $(".src-sel", r).checked);
  }
  if (!data.tags.some((t) => String(t.id) === igTagFilter) && igTagFilter !== "none") igTagFilter = "";
  $$("[data-sfilter]", view).forEach((b) => (b.onclick = () => {
    igTagFilter = b.dataset.sfilter;
    $$("[data-sfilter]", view).forEach((x) => x.classList.toggle("on", x === b));
    applySourceFilter();
  }));
  $$(".src-sel", view).forEach((c) => (c.onchange = updateBulk));
  $("#sel-all", view)?.addEventListener("change", (e) => {
    for (const r of visibleRows()) $(".src-sel", r).checked = e.target.checked;
    updateBulk();
  });
  $("#bulk-clear", view)?.addEventListener("click", () => {
    $$(".src-sel", view).forEach((c) => (c.checked = false));
    updateBulk();
  });
  async function bulk(mode) {
    const ids = selectedIds();
    if (!ids.length) return;
    const names = await tagDialog({
      title: mode === "add" ? `Adicionar tag a ${ids.length} perfil(is)` : `Remover tag de ${ids.length} perfil(is)`,
      intro: mode === "add"
        ? "As vagas desses perfis, inclusive as que já foram importadas, passam a aparecer no filtro desta tag na biblioteca."
        : "Escolha as tags que vão sair dos perfis selecionados. As outras tags continuam.",
      suggestions: tagNames,
      confirm: mode === "add" ? "Adicionar" : "Remover",
      allowEmpty: false,
    });
    if (!names) return;
    await api("/instagram/sources/tags", { method: "POST", body: { source_ids: ids, [mode]: names } });
    toast(mode === "add" ? `Tag aplicada em ${ids.length} perfil(is).` : `Tag removida de ${ids.length} perfil(is).`, "success");
    reload();
  }
  $("#bulk-add", view)?.addEventListener("click", () => bulk("add").catch((err) => toast(err.message, "error")));
  $("#bulk-remove", view)?.addEventListener("click", () => bulk("remove").catch((err) => toast(err.message, "error")));
  $$("[data-tags]", view).forEach((b) => (b.onclick = async () => {
    const src = data.sources.find((x) => x.id === Number(b.dataset.tags));
    const names = await tagDialog({
      title: `Tags de @${src.username}`,
      intro: "Use tags para agrupar perfis (ex.: por cidade). Na biblioteca de vagas, você filtra as vagas pela tag do perfil de origem.",
      initial: src.tags.map((t) => t.name),
      suggestions: tagNames,
    });
    if (!names) return;
    try {
      await api(`/instagram/sources/${src.id}/tags`, { method: "PUT", body: { tags: names } });
      toast("Tags salvas.", "success");
      reload();
    } catch (err) {
      toast(err.message, "error");
    }
  }));
  applySourceFilter();

  $("#sync-all", view).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const r = await api("/instagram/sync", { method: "POST" });
      toast(`${r.imported} vaga(s) nova(s) importada(s)${r.duplicate ? `, ${r.duplicate} duplicada(s) ignorada(s)` : ""}${r.failedSources ? `, ${r.failedSources} perfil(is) com erro` : ""}.`, r.failedSources ? "error" : "success");
      refreshReviewBadge();
      reload();
    }, "Sincronizando…");

  $("#ig-settings", view).onsubmit = (e) => {
    e.preventDefault();
    const body = {};
    $$("input[name], select[name]", e.target).forEach((i) => !i.disabled && (body[i.name] = i.value));
    body.ig_auto_enhance = $("#ig-ig_auto_enhance", view).checked ? "1" : "0";
    withBusy(e.submitter, async () => {
      state.settings = await api("/settings", { method: "PUT", body });
      toast("Conexão salva.", "success");
      reload();
    });
  };

  $("#detect", view).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const accounts = await api("/instagram/detect", { method: "POST" });
      const out = $("#detect-out", view);
      if (!accounts.length) {
        out.innerHTML = '<span style="color:var(--danger)">Nenhuma conta comercial do Instagram encontrada nas Páginas deste token.</span>';
        return;
      }
      const input = $("#ig-ig_business_id", view);
      if (accounts.length === 1) {
        input.value = accounts[0].id;
        out.innerHTML = `<span style="color:var(--ok)">Encontrada: @${esc(accounts[0].username)} (Página ${esc(accounts[0].page)}). Clique em Salvar conexão.</span>`;
      } else {
        out.innerHTML = `Escolha a conta: ${accounts.map((a) => `<button type="button" class="link-btn" data-pick="${esc(a.id)}">@${esc(a.username)}</button>`).join(" · ")}`;
        $$("[data-pick]", out).forEach((b) => (b.onclick = () => {
          input.value = b.dataset.pick;
          out.textContent = "Conta escolhida. Clique em Salvar conexão.";
        }));
      }
    }, "Buscando…");

  // Atividade recente
  try {
    const items = await api("/instagram/activity");
    const box = $("#activity", view);
    if (!box) return;
    box.innerHTML = items.length
      ? items.map((it) => {
          const key = it.status === "imported" && it.detail ? "imported_dup" : it.status;
          const [label, cls] = IG_STATUS[key] || [it.status, ""];
          return `<div class="list-item">
            <span class="badge ${cls}">${label}</span>
            <div class="grow"><div class="title" style="font-weight:500">${it.job_title ? esc(it.job_title) : esc(it.detail || "—")}</div>
              <div class="small muted">@${esc(it.username || "?")}${it.posted_at ? ` · postado ${esc(fmtDate(it.posted_at))}` : ""}${(it.status === "duplicate" || key === "imported_dup") && it.detail ? ` · ${esc(it.detail)}` : ""}</div></div>
            ${it.job_id && it.status === "imported" && it.job_status ? `<button class="btn ghost sm" data-open-job="${it.job_id}">${icon("edit")}Abrir</button>` : ""}
            ${it.permalink ? `<a class="btn ghost sm" href="${esc(it.permalink)}" target="_blank" rel="noopener" title="Ver no Instagram">${icon("external")}</a>` : ""}
          </div>`;
        }).join("")
      : `<div class="card-pad muted small">Nenhuma publicação importada ainda.</div>`;
    $$("[data-open-job]", box).forEach((b) => (b.onclick = () => openJobEditor(Number(b.dataset.openJob))));
  } catch (err) {
    toast(err.message, "error");
  }
}

// ------------------------------------------------------------------ custos de IA
const costState = { days: 30 };

// ------------------------------------------------------------------ modelos de IA (prompts salvos)
const TPL_KIND_LABEL = { job: "Vagas", post: "Outros posts" };
const TPL_SIZE_LABEL = { vertical: "Vertical (2:3)", square: "Quadrado (1:1)", horizontal: "Horizontal (3:2)" };
const TPL_ENGINES = {
  svg: { label: "Desenho em SVG", short: "SVG", hint: "A IA de texto desenha a arte em vetor. Os textos saem sempre corretos e o custo é baixo, mas o visual é gráfico: formas, cores, ícones e tipografia, sem fotos." },
  openrouter: { label: "Gerador de imagem (OpenRouter)", short: "OpenRouter", hint: "Faz fotos e ilustrações com o modelo que você escolher. Confira os textos, que às vezes saem com erro de letra." },
  openai: { label: "OpenAI (gpt-image-1)", short: "OpenAI", hint: "Ilustrações e fotos com a OpenAI. Confira os textos, que às vezes saem com erro de letra." },
};
const viaOpenRouter = (settings) => settings?.ai_provider?.effective !== "direct";
/** O gerador que vai fazer a arte: com a OpenRouter em uso, os modelos feitos para a OpenAI passam por ela. */
const tplEngine = (engine, settings) => TPL_ENGINES[engine === "openai" && viaOpenRouter(settings) ? "openrouter" : engine] || TPL_ENGINES.openrouter;
/** A chave que o gerador usa já está salva? */
const aiReady = (settings, engine) =>
  viaOpenRouter(settings) || engine === "openrouter" ? Boolean(settings?.openrouter_api_key?.isSet) : engine === "svg" || Boolean(settings?.openai_api_key?.isSet);

// ---- lista de modelos da OpenRouter
let modelLists = null;
const loadModels = () => (modelLists ||= api("/ai/models").catch(() => null).then((r) => {
  if (!r?.text.length) modelLists = null; // lista fora do ar: tenta de novo na próxima vez
  return r || { text: [], image: [] };
}));
const modelPrice = (m) => (m.input == null || m.output == null ? "" : m.input + m.output === 0 ? "grátis" : `${fmtUsd(m.input, 2)} entrada e ${fmtUsd(m.output, 2)} saída por milhão de tokens`);
/** Janela para escolher um modelo da OpenRouter, com busca e preço. Preenche o campo recebido. */
async function pickModel(input) {
  const isImage = input.dataset.model === "image";
  const m = openModal(`
    <div class="modal-head"><h2>Modelo de ${isImage ? "imagem" : "texto"}</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
    <div class="modal-body">
      <input type="search" id="pm-q" placeholder="Buscar por nome ou fornecedor, ex.: gemini" aria-label="Buscar modelo" autocomplete="off">
      <p class="small muted" style="margin:8px 0 12px">${isImage ? "Preços em dólar por milhão de tokens. Alguns cobram por imagem: veja na página do modelo na OpenRouter." : "Só modelos que leem imagem e respondem no formato que o sistema usa. Preços em dólar por milhão de tokens."}</p>
      <div class="model-list" id="pm-list"><div class="muted small">Carregando…</div></div>
    </div>`, { narrow: true });
  const list = (await loadModels())[isImage ? "image" : "text"];
  const box = $("#pm-list", m.el);
  if (!box) return;
  const draw = () => {
    const words = $("#pm-q", m.el).value.toLowerCase().split(/\s+/).filter(Boolean);
    const found = list.filter((x) => words.every((w) => `${x.name} ${x.id}`.toLowerCase().includes(w)));
    box.innerHTML = found.length
      ? found.map((x) => `<button type="button" class="model-item ${x.id === input.value.trim() ? "on" : ""}" data-id="${esc(x.id)}"><strong>${esc(x.name)}</strong><span>${esc(x.id)}</span><span>${esc([modelPrice(x), modelEnds(x) && `sai do ar em ${modelEnds(x)}`].filter(Boolean).join(" · "))}</span></button>`).join("")
      : `<div class="muted small">${list.length ? "Nenhum modelo com esse nome." : "Não foi possível carregar a lista agora. Digite o ID do modelo no campo."}</div>`;
    $$(".model-item", box).forEach((b) => (b.onclick = () => {
      input.value = b.dataset.id;
      input.dispatchEvent(new Event("input"));
      m.close(true);
    }));
  };
  $("#pm-q", m.el).oninput = draw;
  draw();
  $(".model-item.on", box)?.scrollIntoView({ block: "center" });
  if (!isTouch()) $("#pm-q", m.el).focus({ preventScroll: true });
}
const modelEnds = (m) => (m?.expires ? new Date(`${m.expires.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "");
/** Nome e preço do modelo digitado, com aviso se ele não estiver na lista ou for sair do ar. */
function showModelInfo(el, list, id) {
  if (!el) return;
  const m = list.find((x) => x.id === id);
  const ends = modelEnds(m);
  el.classList.toggle("warn", Boolean(id && list.length && (!m || ends)));
  el.textContent = !id || !list.length ? "" : !m ? "Este modelo não está na lista da OpenRouter para este uso. Confira o ID." : [m.name, modelPrice(m), ends && `sai do ar em ${ends}: troque antes`].filter(Boolean).join(" · ");
}
const TPL_IMAGE_FIELDS = [
  ["titulo", "cargo ou título"], ["empresa", "empresa"], ["local", "cidade/UF"], ["salario", "salário"],
  ["destaques", "requisitos e benefícios"], ["chamada", "chamada para ação"], ["etiqueta", "etiqueta do post"],
  ["marca", "nome da marca"], ["cena", "cena sugerida pela IA"],
];
const TPL_EXAMPLES = {
  image: [
    ["Cartaz moderno", `Cartaz vertical de vaga de emprego para o grupo de WhatsApp "{marca}". Design moderno e limpo, fundo azul-escuro com detalhes em amarelo, tipografia grande e legível.
No topo, uma etiqueta amarela escrita "VAGA DE EMPREGO". Título principal bem grande: "{titulo}".
Abaixo: "{empresa}" e "{local}" com um ícone de localização. Se houver, salário em destaque: "{salario}".
Lista com ícones de check: {destaques}.
Botão no rodapé: "{chamada}". Ilustração de fundo discreta: {cena}.`],
    ["Foto com texto", `Foto realista e profissional de: {cena}. Faixa escura em degradê na parte de baixo da imagem.
Sobre a faixa, em letras brancas grandes e em negrito: "{titulo}". Logo abaixo, menor: "{local}".
Etiqueta amarela no canto superior esquerdo: "{etiqueta}". No rodapé, pequeno: "{marca}".`],
  ],
  text: [
    ["Objetivo com emojis", `Siga esta estrutura, mostrando cada parte só se a informação existir:
📢 *VAGA: CARGO EM MAIÚSCULAS*
🏢 Empresa · 📍 Cidade/UF · 💰 Salário
✅ *Requisitos:* lista curta com "•"
🎁 *Benefícios:* lista curta com "•"
📩 *Como se candidatar:* o contato exatamente como informado
Tom direto e animado, frases curtas, no máximo 14 linhas.`],
    ["Formal sem emojis", `Tom formal e profissional, sem emojis.
Comece com uma frase de abertura apresentando a vaga e a empresa.
Depois use tópicos com hífen nas seções *Atividades*, *Requisitos*, *Benefícios* e *Como se candidatar*.
Termine com uma frase curta de incentivo.`],
  ],
};
let tplTab = "image";

async function renderTemplates(view) {
  const [all, settings] = await Promise.all([api("/templates"), loadSettings().catch(() => null)]);
  const list = all.filter((t) => t.type === tplTab);
  const missing = [...new Set(list.filter((t) => t.type === "image" && !aiReady(settings, t.engine)).map((t) => viaOpenRouter(settings) ? "OpenRouter" : tplEngine(t.engine, settings).short))];
  const tab = (key, label) => `<button data-ttab="${key}" class="${tplTab === key ? "active" : ""}">${label} <span class="tab-count">${all.filter((t) => t.type === key).length}</span></button>`;
  view.innerHTML = `
    <div class="toolbar">
      <div class="tabs">${tab("image", "Imagens")}${tab("text", "Descrições")}</div>
      <span class="spacer"></span>
      <button class="btn" id="tpl-new" ${need("modelos.editar")}>${icon("plus")}Novo modelo de ${tplTab === "image" ? "imagem" : "descrição"}</button>
    </div>
    <p class="muted small" style="margin:-6px 0 16px">${tplTab === "image"
      ? "Salve prompts com o seu padrão visual. No editor da vaga, escolha o modelo em <strong>Gerar imagem com IA</strong>: a IA lê o texto da vaga, preenche os campos do modelo e cria a arte com o gerador escolhido. Você pode anexar uma arte de referência para a IA seguir o estilo."
      : "Salve orientações de estrutura, tom e formatação. No editor, escolha o modelo em <strong>Texto com IA</strong>. A IA continua usando só as informações da vaga, sem inventar dados."}</p>
    ${missing.length ? `<div class="notice warn"><strong>Falta a chave da ${missing.join(" e da ")}</strong> em <a href="#/configuracoes">Configurações</a> para gerar imagens com estes modelos.</div>` : ""}
    ${list.length ? `<div class="tpl-grid">${list.map((t) => tplCard(t, settings)).join("")}</div>` : `<div class="card empty">${icon(tplTab === "image" ? "image" : "sparkles")}<h3>Nenhum modelo de ${tplTab === "image" ? "imagem" : "descrição"}</h3>
      <p>${tplTab === "image" ? "Crie um modelo para gerar as artes das vagas sempre no mesmo padrão." : "Crie um modelo para as descrições saírem sempre com a mesma estrutura e tom."}</p>
      <button class="btn" id="tpl-empty" ${need("modelos.editar")}>${icon("plus")}Criar modelo</button></div>`}`;

  const reload = () => renderTemplates(view);
  $$("[data-ttab]", view).forEach((b) => (b.onclick = () => { tplTab = b.dataset.ttab; reload(); }));
  const create = () => openTemplateEditor({ type: tplTab }, reload);
  $("#tpl-new", view).onclick = create;
  $("#tpl-empty", view)?.addEventListener("click", create);
  $$("[data-tpl]", view).forEach((b) => (b.onclick = async () => {
    const t = all.find((x) => x.id === Number(b.dataset.id));
    const action = b.dataset.tpl;
    if (action === "edit") return openTemplateEditor(t, reload);
    if (action === "copy") return openTemplateEditor({ ...t, id: null, name: `${t.name} (cópia)`, is_default: 0 }, reload);
    if (action === "default") {
      return withBusy(b, async () => {
        await api(`/templates/${t.id}`, { method: "PUT", body: { is_default: !t.is_default } });
        toast(t.is_default ? "Este modelo deixou de ser o padrão." : `"${t.name}" agora é o padrão para ${TPL_KIND_LABEL[t.kind].toLowerCase()}.`, "success");
        reload();
      });
    }
    if (action === "delete") {
      if (!(await confirmDialog({ title: "Excluir modelo", message: `O modelo "${t.name}" será excluído. As imagens e textos já gerados com ele não mudam.`, confirm: "Excluir", danger: true }))) return;
      return withBusy(b, async () => {
        await api(`/templates/${t.id}`, { method: "DELETE" });
        toast("Modelo excluído.", "success");
        reload();
      });
    }
  }));
}

function tplCard(t, settings) {
  const badges = [`<span class="badge">${TPL_KIND_LABEL[t.kind]}</span>`];
  if (t.is_default) badges.unshift(`<span class="badge ok">${icon("check").replace("<svg", '<svg width="11" height="11"')} Padrão</span>`);
  if (t.type === "image") {
    badges.push(`<span class="badge" title="${esc(t.model || "")}">${tplEngine(t.engine, settings).short}${t.engine === "openrouter" && t.model ? ` · ${esc(t.model.split("/").pop())}` : ""}</span>`);
    badges.push(`<span class="badge">${TPL_SIZE_LABEL[t.size]}</span>`);
    if (t.quality === "high") badges.push(`<span class="badge">Alta qualidade</span>`);
    if (t.reference_image) badges.push(`<span class="badge brand">Com referência</span>`);
  }
  return `<article class="card tpl-card">
    ${t.type === "image" ? `<div class="tpl-thumb">${t.reference_image ? `<img src="${imgUrl(t.reference_image)}" alt="Arte de referência" loading="lazy">` : `<div class="tpl-noref">${icon("image")}<span>Sem arte de referência</span></div>`}</div>` : ""}
    <div class="tpl-body">
      <h3>${esc(t.name)}</h3>
      <div class="job-badges">${badges.join("")}</div>
      <p class="tpl-prompt">${esc(t.prompt)}</p>
    </div>
    <div class="tpl-foot">
      <button class="btn secondary sm" ${need("modelos.editar")} data-tpl="edit" data-id="${t.id}">${icon("edit")}Editar</button>
      <button class="btn ghost sm" ${need("modelos.editar")} data-tpl="default" data-id="${t.id}" title="${t.is_default ? "Deixar de usar como padrão" : `Pré-selecionar este modelo no editor de ${TPL_KIND_LABEL[t.kind].toLowerCase()}`}">${t.is_default ? "Tirar padrão" : "Tornar padrão"}</button>
      <span class="spacer"></span>
      <button class="btn ghost sm" ${need("modelos.editar")} data-tpl="copy" data-id="${t.id}" title="Criar uma cópia para variar o modelo">Duplicar</button>
      <button class="btn ghost sm" ${need("modelos.editar", "excluir")} data-tpl="delete" data-id="${t.id}" title="Excluir">${icon("trash")}</button>
    </div>
  </article>`;
}

async function openTemplateEditor(tpl, onSaved) {
  const type = tpl.type;
  const isImage = type === "image";
  const settings = isImage ? await loadSettings().catch(() => null) : null;
  const settingsModel = settings?.openrouter_image_model?.value || "";
  const engines = Object.entries(TPL_ENGINES).filter(([v]) => v !== "openai" || !viaOpenRouter(settings));
  // Modelo novo: começa pelo gerador que já tem chave
  const wanted = tpl.engine || ["openrouter", "openai"].find((v) => aiReady(settings, v)) || "svg";
  const engine = engines.some(([v]) => v === wanted) ? wanted : "openrouter";
  let reference = tpl.reference_image || null;
  const m = openModal(`
    <div class="modal-head"><h2>${tpl.id ? "Editar" : "Novo"} modelo de ${isImage ? "imagem" : "descrição"}</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
    <div class="modal-body">
      <div class="grid-2">
        <div class="field"><label for="tp-name">Nome *</label><input id="tp-name" type="text" maxlength="60" value="${esc(tpl.name || "")}" placeholder="${isImage ? "Ex.: Arte azul com foto" : "Ex.: Objetivo com emojis"}"></div>
        <div class="field"><label for="tp-kind">Usar em</label><select id="tp-kind">${Object.entries(TPL_KIND_LABEL).map(([v, l]) => `<option value="${v}" ${(tpl.kind || "job") === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      </div>
      <div class="field">
        <div class="row"><label for="tp-prompt">Prompt *</label><span class="spacer"></span><span class="small muted">Exemplos:</span>
          ${TPL_EXAMPLES[type].map(([label], i) => `<button type="button" class="link-btn small" data-example="${i}">${esc(label)}</button>`).join(" · ")}</div>
        <textarea id="tp-prompt" rows="${isImage ? 9 : 10}" maxlength="4000" placeholder="${isImage ? "Descreva o visual da arte e onde vai cada informação. Use os campos abaixo." : "Descreva a estrutura, o tom, os emojis e a formatação da descrição."}">${esc(tpl.prompt || "")}</textarea>
        ${isImage
          ? `<div class="tpl-fields">${TPL_IMAGE_FIELDS.map(([k, l]) => `<button type="button" class="chip-btn" data-field="${k}" title="${esc(l)}">{${k}}</button>`).join("")}</div>
             <span class="hint">A IA lê o texto da vaga e preenche os campos (campos sem informação ficam vazios). Se o prompt não usar nenhum campo, o conteúdo da vaga é acrescentado no fim.</span>`
          : `<span class="hint">Vale para o botão <strong>Gerar texto</strong>. As instruções digitadas no editor continuam valendo e são somadas ao modelo.</span>`}
      </div>
      ${isImage ? `
      <div class="field"><label>Gerador</label>
        <div class="engine-opts">${engines.map(([v, e]) => `<label class="engine-opt"><input type="radio" name="tp-engine" value="${v}" ${engine === v ? "checked" : ""}><span><strong>${e.label}</strong><small>${e.hint}</small></span></label>`).join("")}</div>
      </div>
      <div class="field" id="tp-model-box"><label for="tp-model">Modelo da OpenRouter</label>
        <div class="model-row"><input id="tp-model" type="text" maxlength="100" data-model="image" value="${esc(tpl.model || "")}" placeholder="Padrão: ${esc(settingsModel)}" autocomplete="off" autocapitalize="off" spellcheck="false">
          <button type="button" class="btn secondary sm" id="tp-pick">Escolher</button></div>
        <span class="hint">Deixe vazio para usar o padrão das Configurações.</span><span class="hint model-info" id="tp-model-info"></span>
      </div>
      <div class="grid-2">
        <div class="field"><label for="tp-size">Formato</label><select id="tp-size">${Object.entries(TPL_SIZE_LABEL).map(([v, l]) => `<option value="${v}" ${(tpl.size || "vertical") === v ? "selected" : ""}>${l}${v === "vertical" ? " — feed e WhatsApp" : ""}</option>`).join("")}</select></div>
        <div class="field"><label for="tp-quality">Qualidade</label><select id="tp-quality">
          <option value="medium" ${tpl.quality !== "high" ? "selected" : ""}>Média (mais barata)</option>
          <option value="high" ${tpl.quality === "high" ? "selected" : ""}>Alta (texto mais nítido, custa mais)</option></select></div>
      </div>
      <div class="field"><label>Arte de referência (opcional)</label>
        <div class="tpl-ref" id="tp-ref"></div>
        <input type="file" id="tp-file" accept="image/*" hidden>
        <span class="hint">A IA segue o estilo desta imagem (cores, layout, tipografia) e troca os textos pelos da vaga. Use uma arte sua.</span>
      </div>` : ""}
      <label class="check"><input type="checkbox" id="tp-default" ${tpl.is_default ? "checked" : ""}> Usar como padrão (já vem selecionado no editor)</label>
    </div>
    <div class="modal-foot"><button class="btn secondary" data-close>Cancelar</button><button class="btn" id="tp-save">${icon("check")}Salvar modelo</button></div>`);
  const f = (sel) => $(sel, m.el);
  const ta = f("#tp-prompt");
  $$("[data-example]", m.el).forEach((b) => (b.onclick = async () => {
    const [label, text] = TPL_EXAMPLES[type][Number(b.dataset.example)];
    if (ta.value.trim() && !(await confirmDialog({ title: "Usar exemplo", message: `O prompt atual será substituído pelo exemplo "${label}".`, confirm: "Substituir" }))) return;
    ta.value = text;
    if (!f("#tp-name").value.trim()) f("#tp-name").value = label;
    ta.focus();
  }));
  $$("[data-field]", m.el).forEach((b) => (b.onclick = () => {
    const token = `{${b.dataset.field}}`;
    const start = ta.selectionStart ?? ta.value.length;
    ta.value = ta.value.slice(0, start) + token + ta.value.slice(ta.selectionEnd ?? start);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = start + token.length;
  }));
  function drawRef() {
    const box = f("#tp-ref");
    if (!box) return;
    box.innerHTML = reference
      ? `<img src="${imgUrl(reference)}" alt="Arte de referência"><div class="row" style="gap:6px"><button type="button" class="btn secondary sm" id="tp-pick">${icon("upload")}Trocar</button><button type="button" class="btn ghost sm" id="tp-rm">${icon("trash")}Remover</button></div>`
      : `<button type="button" class="btn secondary sm" id="tp-pick">${icon("upload")}Enviar arte de referência</button>`;
    f("#tp-pick").onclick = () => f("#tp-file").click();
    f("#tp-rm")?.addEventListener("click", () => { reference = null; drawRef(); });
  }
  if (isImage) {
    drawRef();
    const syncEngine = () => {
      const value = $("[name=tp-engine]:checked", m.el)?.value;
      f("#tp-model-box").hidden = value !== "openrouter";
      $$(".engine-opt", m.el).forEach((o) => o.classList.toggle("on", $("input", o).checked));
      f("#tp-engine-warn")?.remove();
      if (!aiReady(settings, value)) {
        f("#tp-model-box").insertAdjacentHTML("beforebegin", `<div class="small" id="tp-engine-warn" style="color:var(--warn);margin:-6px 0 12px">Configure a chave da ${value === "openai" ? "OpenAI" : "OpenRouter"} em Configurações para gerar com este modelo.</div>`);
      }
    };
    $$("[name=tp-engine]", m.el).forEach((r) => (r.onchange = syncEngine));
    syncEngine();
    f("#tp-pick").onclick = () => pickModel(f("#tp-model"));
    loadModels().then(({ image }) => {
      if (!f("#tp-model")) return;
      const sync = () => showModelInfo(f("#tp-model-info"), image, f("#tp-model").value.trim());
      f("#tp-model").oninput = sync;
      sync();
    });
    f("#tp-file").onchange = async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      const form = new FormData();
      form.append("image", file);
      try {
        reference = (await api("/uploads", { method: "POST", form })).image;
        drawRef();
      } catch (err) {
        toast(err.message, "error");
      }
    };
  }
  f("#tp-save").onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      const body = { type, name: f("#tp-name").value, kind: f("#tp-kind").value, prompt: ta.value, is_default: f("#tp-default").checked };
      if (isImage) {
        const engineValue = $("[name=tp-engine]:checked", m.el).value;
        Object.assign(body, { engine: engineValue, model: engineValue === "openrouter" ? f("#tp-model").value.trim() : null, size: f("#tp-size").value, quality: f("#tp-quality").value, reference_image: reference });
      }
      await api(tpl.id ? `/templates/${tpl.id}` : "/templates", { method: tpl.id ? "PUT" : "POST", body });
      toast("Modelo salvo.", "success");
      m.close(true);
      onSaved?.();
    });
  if (!isTouch()) setTimeout(() => f("#tp-name").focus(), 30);
}

async function renderCosts(view) {
  view.innerHTML = `<div class="muted">Carregando…</div>`;
  const [c, s] = await Promise.all([api(`/costs?days=${costState.days}`), loadSettings(true)]);
  const money = (usd) => (c.rate ? `${fmtBrl(usd * c.rate)}<span class="sub">${fmtUsd(usd)}</span>` : fmtUsd(usd));
  const max = Math.max(...c.series.map((d) => d.cost), 0);
  const tokens = (r) =>
    `${fmtInt(r.input_tokens)} / ${fmtInt(r.output_tokens)}${r.cache_read_tokens ? ` <span class="muted">(+${fmtInt(r.cache_read_tokens)} cache)</span>` : ""}${r.image_input_tokens ? ` <span class="muted">(+${fmtInt(r.image_input_tokens)} img)</span>` : ""}`;
  const table = (rows, first, firstCell) =>
    rows.length
      ? `<div class="table-wrap"><table class="table"><thead><tr><th>${first}</th><th class="num">Chamadas</th><th class="num">Tokens entrada / saída</th><th class="num">Custo</th></tr></thead>
          <tbody>${rows.map((r) => `<tr><td>${firstCell(r)}</td><td class="num">${fmtInt(r.calls)}</td><td class="num">${tokens(r)}</td><td class="num"><strong>${money(r.cost)}</strong>${r.unpriced ? ` <span class="badge warn" title="Modelo sem preço cadastrado">${r.unpriced} sem preço</span>` : ""}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="card-pad muted small">Nenhum uso no período.</div>`;

  view.innerHTML = `
    <div class="toolbar">
      <div class="tabs">${[7, 30, 90].map((d) => `<button data-days="${d}" class="${costState.days === d ? "active" : ""}">${d} dias</button>`).join("")}</div>
      <span class="spacer"></span>
      <label class="sort-label"><span>Cotação do dólar (R$)</span>
        <input type="text" id="rate" inputmode="decimal" value="${esc(String(s.usd_brl.value).replace(".", ","))}" placeholder="ex.: 5,40" style="width:90px"></label>
      <button class="btn secondary sm" id="save-rate">Aplicar</button>
    </div>
    <div class="stats">
      <div class="card stat"><div class="num money">${money(c.totals.today.cost)}</div><div class="lbl">Hoje · ${plural(c.totals.today.calls, "chamada", "chamadas")}</div></div>
      <div class="card stat"><div class="num money">${money(c.totals.month.cost)}</div><div class="lbl">Neste mês · ${plural(c.totals.month.calls, "chamada", "chamadas")}</div></div>
      <div class="card stat"><div class="num money">${money(c.totals.period.cost)}</div><div class="lbl">Últimos ${c.days} dias · ${plural(c.totals.period.calls, "chamada", "chamadas")}</div></div>
      <div class="card stat"><div class="num money">${money(c.projection30)}</div><div class="lbl">Projeção para 30 dias no ritmo da última semana · média ${fmtUsd(c.averagePerCall)} por chamada</div></div>
    </div>

    <section class="card card-pad" style="margin-bottom:20px">
      <div class="section-title"><h2>Gasto por dia</h2><span class="small muted">Total desde o início: ${fmtUsd(c.totals.all.cost)} em ${plural(c.totals.all.calls, "chamada", "chamadas")}</span></div>
      ${max > 0
        ? `<div class="bars">${c.series.map((d) => `<div class="bar" title="${esc(new Date(`${d.day}T12:00:00`).toLocaleDateString("pt-BR"))}: ${esc(fmtUsd(d.cost))} · ${d.calls} chamada(s)"><span style="height:${Math.max(d.cost > 0 ? 3 : 0, (d.cost / max) * 100)}%"></span></div>`).join("")}</div>
           <div class="bars-axis"><span>${esc(new Date(`${c.series[0].day}T12:00:00`).toLocaleDateString("pt-BR"))}</span><span>Hoje</span></div>`
        : `<div class="empty" style="padding:28px">${icon("coins")}<h3>Nenhum gasto registrado ainda</h3><p>Cada uso da IA (gerar texto, arte, ilustração ou restauração de imagem) passa a aparecer aqui com tokens e custo.</p></div>`}
    </section>

    <div class="grid-2" style="align-items:start;gap:20px">
      <section class="card"><div class="card-pad" style="padding-bottom:6px"><h2 style="font-size:16px">Por tipo de uso</h2></div>
        ${table(c.byOperation, "Uso", (r) => esc(r.label))}</section>
      <section class="card"><div class="card-pad" style="padding-bottom:6px"><h2 style="font-size:16px">Por modelo</h2></div>
        ${table(c.byModel, "Modelo", (r) => `<span class="nowrap">${esc(r.model)}</span><span class="sub">${{ anthropic: "Anthropic", openai: "OpenAI", openrouter: "OpenRouter" }[r.provider] || esc(r.provider)}</span>`)}
        ${c.byAdmin.length ? `<div class="card-pad small muted" style="border-top:1px solid var(--border)">Por usuário: ${c.byAdmin.map((a) => `${esc(a.name)} ${fmtUsd(a.cost)}`).join(" · ")}</div>` : ""}</section>
    </div>

    <section class="card" style="margin-top:20px">
      <div class="card-pad" style="padding-bottom:6px"><h2 style="font-size:16px">Chamadas recentes</h2></div>
      ${c.recent.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Quando</th><th>Uso</th><th>Modelo</th><th class="num">Entrada / saída</th><th class="num">Custo</th></tr></thead>
        <tbody>${c.recent.map((r) => `<tr><td>${esc(fmtDate(r.created_at))}<div class="small muted">${esc(r.admin_name || "—")}</div></td>
          <td>${esc(r.label)}${r.outcome !== "ok" ? ` <span class="badge warn">${r.outcome === "refusal" ? "recusada" : "incompleta"}</span>` : ""}</td>
          <td class="small nowrap">${esc(r.model)}</td><td class="num">${tokens(r)}</td>
          <td class="num">${r.cost_usd == null ? '<span class="muted">sem preço</span>' : esc(fmtUsd(r.cost_usd, 4))}</td></tr>`).join("")}</tbody></table></div>`
        : `<div class="card-pad muted small">Nenhuma chamada registrada.</div>`}
    </section>

    <p class="small muted" style="margin-top:16px">Na OpenRouter, o custo é o que ela informa em cada resposta. Nas chamadas diretas à Anthropic e à OpenAI, é uma estimativa pelos tokens usados e pela tabela de preços oficial${c.prices
      ? ` (${c.prices.anthropic ? `${esc(c.prices.anthropic.model)}: ${fmtUsd(c.prices.anthropic.input, 2)} por milhão de tokens de entrada e ${fmtUsd(c.prices.anthropic.output, 2)} de saída; ` : ""}gpt-image-1: ${fmtUsd(c.prices.openai.input, 2)} texto, ${fmtUsd(c.prices.openai.imageInput, 2)} imagem de entrada e ${fmtUsd(c.prices.openai.output, 2)} imagem gerada, por milhão)` : ""}.
      A cobrança oficial fica na conta de cada provedor. Melhorar imagem sem IA, montar stories e reels não custam tokens.</p>`;

  $$("[data-days]", view).forEach((b) => (b.onclick = () => {
    costState.days = Number(b.dataset.days);
    renderCosts(view);
  }));
  $("#save-rate", view).onclick = (e) =>
    withBusy(e.currentTarget, async () => {
      state.settings = await api("/settings", { method: "PUT", body: { usd_brl: $("#rate", view).value } });
      renderCosts(view);
    });
}

// ------------------------------------------------------------------ usuários e cargos
let usersTab = "usuarios";

/** Resumo de um acesso em uma linha: o que edita, o que só vê e o que pode fazer. */
function accessSummary({ sections, resources }, permissions) {
  const has = (key) => permissions.includes(key);
  const edits = sections.filter((s) => has(`${s.key}.editar`) || has(`${s.key}.usar`)).map((s) => s.label);
  const views = sections.filter((s) => has(`${s.key}.ver`) && !has(`${s.key}.editar`)).map((s) => s.label);
  const extras = resources.filter((r) => has(r.key)).map((r) => r.label[0].toLowerCase() + r.label.slice(1));
  return [
    edits.length ? `<strong>Usa e edita:</strong> ${esc(edits.join(", "))}` : "",
    views.length ? `<strong>Só vê:</strong> ${esc(views.join(", "))}` : "",
    extras.length ? `<strong>Pode:</strong> ${esc(extras.join(", "))}` : "",
  ].filter(Boolean).join("<br>");
}

/** Lista de seções e recursos com o nível de acesso de cada um. */
function accessMatrix({ sections, resources }, permissions) {
  const has = (key) => permissions.includes(key);
  const level = (s) => [...s.levels].reverse().find(([l]) => has(`${s.key}.${l}`))?.[0] || "";
  return `
    <div class="access">
      <h3>Seções</h3>
      ${sections.map((s) => `
        <label class="access-row"><span class="grow"><strong>${esc(s.label)}</strong><small>${esc(s.hint)}</small></span>
          <select data-section="${s.key}"><option value="">Sem acesso</option>${s.levels.map(([l, name]) => `<option value="${l}" ${level(s) === l ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>`).join("")}
      <h3>Recursos</h3>
      ${resources.map((r) => `
        <label class="access-row"><span class="grow"><strong>${esc(r.label)}</strong><small>${esc(r.hint)}</small></span>
          <span class="switch"><input type="checkbox" data-resource="${r.key}" ${has(r.key) ? "checked" : ""}><span></span></span></label>`).join("")}
    </div>`;
}
function bindMatrix(box) {
  const mark = (select) => select.classList.toggle("none", !select.value);
  $$("[data-section]", box).forEach((s) => {
    mark(s);
    s.onchange = () => mark(s);
  });
}
const readMatrix = (box) => [
  ...$$("[data-section]", box).filter((s) => s.value).map((s) => `${s.dataset.section}.${s.value}`),
  ...$$("[data-resource]", box).filter((c) => c.checked).map((c) => c.dataset.resource),
];

async function renderUsers(view) {
  const [users, catalog] = await Promise.all([api("/admins"), api("/roles")]);
  const refresh = () => view.isConnected && renderUsers(view);
  const onUsers = usersTab === "usuarios";
  const userRow = (u) => `
    <div class="list-item user-item ${u.active ? "" : "off"}">
      <div class="avatar">${esc(u.name.charAt(0).toUpperCase())}</div>
      <div class="grow"><div class="title">${esc(u.name)}${u.id === state.admin.id ? ' <span class="badge brand">você</span>' : ""}${u.active ? "" : ' <span class="badge">desativado</span>'}</div>
        <div class="small muted">${esc(u.email)}</div>
        <div class="user-tags"><span class="badge ${u.isAdmin ? "brand" : u.role ? "" : "warn"}">${esc(u.role?.name || "Sem cargo")}</span>${u.custom ? '<span class="badge" title="As permissões deste usuário foram definidas só para ele">acesso próprio</span>' : ""}</div></div>
      <button class="btn secondary sm" data-user="${u.id}">${icon("edit")}Editar</button>
    </div>`;
  const roleRow = (r) => `
    <div class="list-item role-item">
      <div class="avatar">${icon("shield")}</div>
      <div class="grow"><div class="title">${esc(r.name)}</div>
        ${r.description ? `<div class="small muted">${esc(r.description)}</div>` : ""}
        ${r.system ? "" : `<div class="small access-sum">${accessSummary(catalog, r.permissions)}</div>`}</div>
      <span class="small muted">${plural(r.users, "usuário", "usuários")}</span>
      ${r.system ? "" : `<button class="btn secondary sm" data-role="${r.id}">${icon("edit")}Editar</button>`}
    </div>`;
  view.innerHTML = `
    <div class="toolbar">
      <div class="tabs"><button data-utab="usuarios" class="${onUsers ? "active" : ""}">Usuários (${users.length})</button><button data-utab="cargos" class="${onUsers ? "" : "active"}">Cargos (${catalog.roles.length})</button></div>
      <span class="spacer"></span>
      <button class="btn" id="u-new">${icon("plus")}${onUsers ? "Novo usuário" : "Novo cargo"}</button>
    </div>
    <p class="muted small" style="margin:0 0 14px">${onUsers
      ? "Cada pessoa entra com o próprio e-mail e senha. O cargo define o que ela vê e faz; se precisar, personalize o acesso de uma pessoa só."
      : "Mudanças em um cargo valem na hora para todos os usuários dele. Só o Administrador gerencia usuários e cargos."}</p>
    <section class="card"><div class="list">${onUsers ? users.map(userRow).join("") : catalog.roles.map(roleRow).join("")}</div></section>`;
  $$("[data-utab]", view).forEach((b) => (b.onclick = () => {
    usersTab = b.dataset.utab;
    refresh();
  }));
  $("#u-new", view).onclick = () => (onUsers ? openUser(null, catalog, refresh) : openRole(null, catalog, refresh));
  $$("[data-user]", view).forEach((b) => (b.onclick = () => openUser(users.find((u) => u.id === Number(b.dataset.user)), catalog, refresh)));
  $$("[data-role]", view).forEach((b) => (b.onclick = () => openRole(catalog.roles.find((r) => r.id === Number(b.dataset.role)), catalog, refresh)));
}

function openUser(user, catalog, done) {
  const self = user?.id === state.admin.id;
  const m = openModal(`
    <div class="modal-head"><h2>${user ? "Editar usuário" : "Novo usuário"}</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
    <form id="u-form">
      <div class="modal-body">
        <div class="field"><label for="u-name">Nome</label><input id="u-name" type="text" required value="${esc(user?.name || "")}" autocomplete="off"></div>
        <div class="field"><label for="u-email">E-mail</label><input id="u-email" type="email" required value="${esc(user?.email || "")}" autocomplete="off"></div>
        ${self ? "" : `<div class="field"><label for="u-pass">${user ? "Nova senha" : "Senha inicial"}</label><input id="u-pass" type="password" ${user ? "" : "required"} minlength="8" autocomplete="new-password">
          <span class="hint">${user ? "Deixe em branco para manter a atual. Ao trocar, a pessoa precisa entrar de novo." : "Mínimo de 8 caracteres. A pessoa pode trocar depois em Notificações e conta."}</span></div>`}
        <div class="field"><label for="u-role">Cargo</label>
          <select id="u-role" required ${self ? "disabled" : ""}>${user?.role ? "" : '<option value="">Escolha o cargo</option>'}${catalog.roles.map((r) => `<option value="${r.id}" ${user?.role?.id === r.id ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select>
          <span class="hint" id="u-role-hint"></span></div>
        <div id="u-access">
          <label class="check"><input type="checkbox" id="u-custom" ${user?.custom ? "checked" : ""}> Personalizar o acesso só deste usuário</label>
          <div id="u-matrix"></div>
        </div>
        ${user && !self ? `<label class="access-row" style="margin-top:14px"><span class="grow"><strong>Acesso ativo</strong><small>Desligado, a pessoa não entra e para de receber notificações. O histórico dela continua.</small></span>
          <span class="switch"><input type="checkbox" id="u-active" ${user.active ? "checked" : ""}><span></span></span></label>` : ""}
      </div>
      <div class="modal-foot">
        ${user && !self ? `<button type="button" class="btn danger" id="u-del" style="margin-right:auto">${icon("trash")}Remover</button>` : ""}
        <button type="button" class="btn secondary" data-close>Cancelar</button>
        <button type="submit" class="btn">${user ? "Salvar" : "Criar usuário"}</button>
      </div>
    </form>`, { narrow: true });
  const f = (s) => $(s, m.el);
  const box = f("#u-matrix");
  const role = () => catalog.roles.find((r) => r.id === Number(f("#u-role").value));
  let draft = user?.custom ? user.permissions : null; // o que já foi personalizado não se perde ao trocar de cargo
  const sync = () => {
    const r = role();
    const custom = Boolean(r) && !r.system && f("#u-custom").checked;
    f("#u-access").hidden = !r || r.system;
    f("#u-role-hint").innerHTML = !r ? "" : self ? "Você não pode mudar o próprio cargo." : r.system ? "Acesso total, incluindo usuários, cargos e chaves." : custom ? "O acesso abaixo vale no lugar do acesso do cargo." : accessSummary(catalog, r.permissions);
    box.innerHTML = custom ? accessMatrix(catalog, draft || r.permissions) : "";
    bindMatrix(box);
  };
  f("#u-role").onchange = () => {
    if (box.innerHTML) draft = readMatrix(box);
    sync();
  };
  f("#u-custom").onchange = () => {
    if (box.innerHTML) draft = readMatrix(box);
    sync();
  };
  sync();
  f("#u-form").onsubmit = (e) => {
    e.preventDefault();
    withBusy(e.submitter, async () => {
      const body = {
        name: f("#u-name").value,
        email: f("#u-email").value,
        password: f("#u-pass")?.value || "",
        role_id: Number(f("#u-role").value),
        permissions: box.innerHTML ? readMatrix(box) : null,
        active: f("#u-active")?.checked ?? true,
      };
      await api(user ? `/admins/${user.id}` : "/admins", { method: user ? "PUT" : "POST", body });
      m.close();
      toast(user ? "Usuário atualizado." : "Usuário criado.", "success");
      if (self) return boot(); // o nome aparece no menu
      done();
    });
  };
  f("#u-del")?.addEventListener("click", async () => {
    if (!(await confirmDialog({ title: "Remover usuário", message: `${user.name} perde o acesso, e o progresso no Match é apagado. As vagas e publicações continuam. Para guardar o histórico, prefira desativar.`, confirm: "Remover", danger: true }))) return;
    withBusy(f("#u-del"), async () => {
      await api(`/admins/${user.id}`, { method: "DELETE" });
      m.close();
      toast("Usuário removido.", "success");
      done();
    });
  });
}

function openRole(role, catalog, done) {
  const m = openModal(`
    <div class="modal-head"><h2>${role ? "Editar cargo" : "Novo cargo"}</h2><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
    <form id="r-form">
      <div class="modal-body">
        <div class="field"><label for="r-name">Nome do cargo</label><input id="r-name" type="text" required maxlength="60" value="${esc(role?.name || "")}" placeholder="ex.: Social media" autocomplete="off"></div>
        <div class="field"><label for="r-desc">Descrição (opcional)</label><input id="r-desc" type="text" maxlength="200" value="${esc(role?.description || "")}" autocomplete="off"></div>
        <div id="r-matrix">${accessMatrix(catalog, role?.permissions || [])}</div>
      </div>
      <div class="modal-foot">
        ${role ? `<button type="button" class="btn danger" id="r-del" style="margin-right:auto" ${role.users ? 'disabled title="Mude o cargo dos usuários antes de excluir"' : ""}>${icon("trash")}Excluir</button>` : ""}
        <button type="button" class="btn secondary" data-close>Cancelar</button>
        <button type="submit" class="btn">${role ? "Salvar" : "Criar cargo"}</button>
      </div>
    </form>`, { narrow: true });
  const f = (s) => $(s, m.el);
  bindMatrix(m.el);
  f("#r-form").onsubmit = (e) => {
    e.preventDefault();
    withBusy(e.submitter, async () => {
      const body = { name: f("#r-name").value, description: f("#r-desc").value, permissions: readMatrix(f("#r-matrix")) };
      await api(role ? `/roles/${role.id}` : "/roles", { method: role ? "PUT" : "POST", body });
      m.close();
      toast(role ? "Cargo atualizado." : "Cargo criado.", "success");
      done();
    });
  };
  f("#r-del")?.addEventListener("click", async () => {
    if (!(await confirmDialog({ title: "Excluir cargo", message: `O cargo ${role.name} será excluído.`, confirm: "Excluir", danger: true }))) return;
    withBusy(f("#r-del"), async () => {
      await api(`/roles/${role.id}`, { method: "DELETE" });
      m.close();
      toast("Cargo excluído.", "success");
      done();
    });
  });
}

// ------------------------------------------------------------------ notificações e conta
/** Avisos que o acesso da pessoa permite receber. */
const pushTopics = () => [
  can("match.usar", "mascote.ver") && { key: "match_enabled", title: "Vagas novas no Match", hint: "Quando o Mascote traz vagas. Chegando várias juntas, vem um aviso só." },
  can("painel.ver", "instagram.ver") && { key: "weekly_enabled", title: "Resumo semanal de seguidores", hint: "Toda segunda-feira às 8h (horário de MS): quanto cada página ganhou na semana." },
].filter(Boolean);

const INSTALL_STEPS = `
  <ol class="steps">
    <li>Abra este endereço no <strong>Safari</strong> e toque em <strong>Compartilhar</strong> <span class="step-ico">${icon("share")}</span></li>
    <li>Escolha <strong>Adicionar à Tela de Início</strong>. Se aparecer a opção <strong>Abrir como App da Web</strong>, deixe ligada.</li>
    <li>Abra a Central pelo <strong>ícone novo</strong>, entre com o seu acesso e volte a esta tela para ativar.</li>
  </ol>
  <p class="small muted" style="margin:10px 0 0">Precisa do iOS 16.4 ou mais novo. Se o ícone já estava na Tela de Início, apague e adicione de novo: o antigo não recebe notificações.</p>`;

async function renderAccount(view) {
  view.innerHTML = `
    <div class="account">
      <section class="card card-pad" id="push-box"><div class="muted">Carregando…</div></section>
      <section class="card card-pad">
        <div class="section-title"><h2>Minha conta</h2></div>
        <div class="account-who"><div class="avatar">${esc(state.admin.name.charAt(0).toUpperCase())}</div>
          <div class="grow"><strong>${esc(state.admin.name)}</strong><span class="small muted">${esc(state.admin.email)}</span></div>
          <span class="badge ${state.admin.isAdmin ? "brand" : ""}">${esc(state.admin.role?.name || "Sem cargo")}</span></div>
        <form id="pass-form">
          <h3>Trocar senha</h3>
          <input type="text" class="hidden" autocomplete="username" value="${esc(state.admin.email)}" tabindex="-1" aria-hidden="true">
          <div class="field"><label for="p-current">Senha atual</label><input id="p-current" type="password" required autocomplete="current-password"></div>
          <div class="field"><label for="p-new">Nova senha</label><input id="p-new" type="password" required minlength="8" autocomplete="new-password"><span class="hint">Mínimo de 8 caracteres.</span></div>
          <button class="btn secondary" type="submit">Trocar senha</button>
        </form>
      </section>
    </div>`;
  $("#pass-form", view).onsubmit = (e) => {
    e.preventDefault();
    withBusy(e.submitter, async () => {
      await api("/me/password", { method: "PUT", body: { current: $("#p-current", view).value, password: $("#p-new", view).value } });
      e.target.reset();
      toast("Senha alterada.", "success");
    });
  };
  await renderPushBox($("#push-box", view));
}

async function renderPushBox(box) {
  const [device, { devices }] = await Promise.all([pushState(), api("/push")]);
  if (!box.isConnected) return;
  const refresh = () => renderPushBox(box).catch((err) => toast(err.message, "error"));
  const topics = pushTopics();
  const mine = devices.find((d) => d.endpoint === device.endpoint);
  const others = devices.filter((d) => d !== mine);
  const on = device.status === "on" && mine;
  const body = !topics.length
    ? `<p class="muted" style="margin:0">Os avisos são de vagas novas e de seguidores, e o seu acesso não inclui essas seções.</p>`
    : on
    ? `<div class="push-on">${icon("checkCircle")}<span><strong>Ativas neste aparelho</strong><small>${esc(mine.device)}</small></span></div>
       ${mine.last_error ? `<div class="notice warn">O último aviso não foi aceito. ${esc(mine.last_error)}</div>` : ""}
       ${topics.map((t) => `<label class="access-row"><span class="grow"><strong>${t.title}</strong><small>${t.hint}</small></span>
         <span class="switch"><input type="checkbox" data-topic="${t.key}" ${mine[t.key] ? "checked" : ""}><span></span></span></label>`).join("")}
       <div class="row" style="margin-top:16px"><button class="btn secondary sm" data-test="">${icon("bell")}Enviar teste</button>
         ${topics.some((t) => t.key === "weekly_enabled") ? `<button class="btn secondary sm" data-test="weekly">Enviar o resumo agora</button>` : ""}
         <button class="btn ghost sm" id="push-off">Desativar</button></div>`
    : device.status === "install"
    ? `<p style="margin:0 0 12px">No iPhone, as notificações funcionam com a Central na Tela de Início:</p>${INSTALL_STEPS}`
    : device.status === "denied"
    ? `<div class="notice warn" style="margin:0">As notificações estão bloqueadas neste aparelho. ${isStandalone() ? "Libere em <strong>Ajustes → Notificações → TEDSP</strong>" : "Libere nas permissões deste site, no navegador,"} e volte aqui.</div>`
    : device.status === "old"
    ? `<div class="notice warn" style="margin:0">Este iPhone precisa do iOS 16.4 ou mais novo para receber notificações. Atualize em Ajustes → Geral → Atualização de Software.</div>`
    : device.status === "unsupported"
    ? `<p class="muted" style="margin:0">Este navegador não recebe notificações. Use o Chrome, o Edge, o Firefox ou o Safari atualizado, em um endereço https.</p>`
    : `<p style="margin:0 0 14px">Receba um aviso neste aparelho, mesmo com a Central fechada:</p>
       <ul class="push-list">${topics.map((t) => `<li>${icon("check")}<span><strong>${t.title}</strong><small>${t.hint}</small></span></li>`).join("")}</ul>
       <button class="btn" id="push-go">${icon("bell")}Ativar notificações</button>`;
  box.innerHTML = `
    <div class="section-title"><h2>Notificações</h2></div>${body}
    ${others.length ? `<h3 style="margin-top:22px">Outros aparelhos</h3>${others.map((d) => `
      <div class="access-row"><span class="grow"><strong>${esc(d.device || "Aparelho")}</strong><small>Desde ${esc(fmtDate(d.created_at))}</small></span>
        <button class="btn ghost sm" data-drop="${d.id}">Remover</button></div>`).join("")}` : ""}`;
  $("#push-go", box)?.addEventListener("click", (e) =>
    withBusy(e.currentTarget, async () => {
      await enablePush(api).finally(refresh);
      toast("Notificações ativadas neste aparelho.", "success");
    }, "Ativando…"));
  $("#push-off", box)?.addEventListener("click", (e) =>
    withBusy(e.currentTarget, async () => {
      await disablePush(api);
      refresh();
    }));
  $$("[data-topic]", box).forEach((c) => (c.onchange = async () => {
    c.disabled = true;
    try {
      await api("/push/subscriptions", { method: "PUT", body: { endpoint: device.endpoint, [c.dataset.topic]: c.checked } });
    } catch (err) {
      c.checked = !c.checked;
      toast(err.message, "error");
    }
    c.disabled = false;
  }));
  $$("[data-test]", box).forEach((b) => (b.onclick = () =>
    withBusy(b, async () => {
      await api("/push/test", { method: "POST", body: { endpoint: device.endpoint, type: b.dataset.test } }).catch((err) => {
        if (err.status === 502) refresh();
        throw err;
      });
      toast("Enviado. Deve aparecer em alguns segundos.", "success");
    })));
  $$("[data-drop]", box).forEach((b) => (b.onclick = () =>
    withBusy(b, async () => {
      await api("/push/subscriptions", { method: "DELETE", body: { id: Number(b.dataset.drop) } });
      refresh();
    })));
}

// Aviso recebido com a tela aberta, ou tocado pela pessoa
navigator.serviceWorker?.addEventListener("message", ({ data }) => {
  if (!state.admin) return;
  if (data?.type === "push") return refreshOpenScreen();
  if (data?.type !== "open") return;
  // Não descarta um texto em edição por causa do aviso
  if ($("#modal-root").children.length) return toast("Termine ou feche esta janela para abrir o aviso.");
  if (location.hash === data.hash) refreshOpenScreen();
  else location.hash = data.hash;
});
/** Contadores e vagas novas do Match, sem recarregar a tela. */
function refreshOpenScreen() {
  if (!state.admin || document.hidden) return;
  refreshReviewBadge();
  $("#view")?._refresh?.();
}
// O sistema aberto pela Tela de Início volta de onde parou, sem recarregar
document.addEventListener("visibilitychange", refreshOpenScreen);

boot();
