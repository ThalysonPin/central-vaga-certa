import sharp from "sharp";

const W = 1080;
const H = 1350;
const FONT = "'Inter', 'Helvetica Neue', Helvetica, Arial, 'DejaVu Sans', sans-serif";

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function clampText(s, max) {
  s = String(s || "").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** Quebra de linha aproximada pela largura média dos caracteres. */
function wrap(text, fontSize, maxWidth, maxLines, widthFactor = 0.56) {
  const charW = fontSize * widthFactor;
  const maxChars = Math.max(6, Math.floor(maxWidth / charW));
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) line = candidate;
    else {
      if (line) lines.push(line);
      line = word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = clampText(kept[maxLines - 1], maxChars - 1) + (kept[maxLines - 1].endsWith("…") ? "" : "…");
    return kept;
  }
  return lines;
}

function shade(hex, amount) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  const n = m ? parseInt(m[1], 16) : 0x1f4fd8;
  const ch = (shift) => {
    const v = (n >> shift) & 255;
    const out = amount < 0 ? v * (1 + amount) : v + (255 - v) * amount;
    return Math.round(Math.min(255, Math.max(0, out))).toString(16).padStart(2, "0");
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/** Renderiza a arte da vaga ou do post (PNG 1080x1350) a partir do conteúdo extraído pela IA. */
export async function renderCard(card, { brandName = "Central Vaga Certa", brandColor = "#1f4fd8" } = {}) {
  const c1 = shade(brandColor, -0.15);
  const c2 = shade(brandColor, -0.55);
  const accent = "#facc15";

  const CTA_Y = H - 250;
  const layouts = [
    { top: 330, big: 100, small: 84, metaGap: 66, rowGap: 74, maxHl: 4 },
    { top: 300, big: 88, small: 74, metaGap: 60, rowGap: 66, maxHl: 4 },
    { top: 300, big: 88, small: 74, metaGap: 60, rowGap: 66, maxHl: 3 },
    { top: 290, big: 80, small: 68, metaGap: 58, rowGap: 64, maxHl: 2 },
  ];
  let body;
  for (const layout of layouts) {
    body = buildBody(card, layout, brandColor, accent);
    if (body.endY <= CTA_Y - 40) break;
  }
  const { parts } = body;

  const cta = clampText(card.cta || (card.label ? "Saiba mais no grupo!" : "Candidate-se já!"), 40);
  // Etiqueta do topo: "VAGA DE EMPREGO" nas vagas; nos posts, a que a IA sugerir (AVISO, DICA…)
  const label = clampText(String(card.label || "VAGA DE EMPREGO").toUpperCase(), 22);
  const labelW = Math.max(240, Math.round(label.length * 23 + 90));
  const ctaY = CTA_Y;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/>
      <stop offset="1" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="${W - 60}" cy="120" r="260" fill="#ffffff" opacity="0.06"/>
  <circle cx="${W - 140}" cy="${H - 120}" r="200" fill="#ffffff" opacity="0.05"/>
  <circle cx="40" cy="${H - 40}" r="140" fill="${accent}" opacity="0.10"/>

  <rect x="80" y="110" width="${labelW}" height="74" rx="37" fill="${accent}"/>
  <text x="${80 + labelW / 2}" y="160" font-size="34" font-weight="800" fill="#1e293b" text-anchor="middle" letter-spacing="3">${esc(label)}</text>

  ${parts.join("\n  ")}

  <rect x="80" y="${ctaY}" width="${W - 160}" height="104" rx="52" fill="${accent}"/>
  <text x="${W / 2}" y="${ctaY + 66}" font-size="44" font-weight="800" fill="#1e293b" text-anchor="middle">${esc(cta)}</text>

  <line x1="80" y1="${H - 100}" x2="${W - 80}" y2="${H - 100}" stroke="#ffffff" stroke-opacity="0.25" stroke-width="2"/>
  <text x="${W / 2}" y="${H - 48}" font-size="34" font-weight="700" fill="#ffffff" text-anchor="middle" letter-spacing="1">${esc(brandName)}</text>
</svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}

function buildBody(card, L, brandColor, accent) {
  // Letras maiúsculas em negrito são mais largas que a média: usa um fator maior para não cortar na borda
  // e reduz a fonte quando uma palavra sozinha não cabe na linha (ex.: ADMINISTRATIVO).
  const UPPER = 0.66;
  const title = (card.headline || "Vaga de emprego").toUpperCase();
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length), 1);
  const headlineSize = Math.min(title.length > 26 ? L.small : L.big, Math.floor((W - 160) / (longest * UPPER)));
  const headline = wrap(title, headlineSize, W - 160, 3, UPPER);
  const parts = [];
  let y = L.top;

  headline.forEach((line, i) => {
    parts.push(
      `<text x="80" y="${y + i * (headlineSize * 1.08)}" font-size="${headlineSize}" font-weight="800" fill="#ffffff" letter-spacing="-1">${esc(line)}</text>`
    );
  });
  y += (headline.length - 1) * headlineSize * 1.08 + headlineSize * 0.5 + 70;

  const meta = [
    card.company && { icon: "building", text: card.company },
    card.location && { icon: "pin", text: card.location },
    card.salary && { icon: "money", text: card.salary },
  ].filter(Boolean);

  for (const m of meta) {
    parts.push(`<circle cx="102" cy="${y - 14}" r="22" fill="${accent}"/>`);
    parts.push(iconPath(m.icon, 102, y - 14));
    parts.push(
      `<text x="142" y="${y}" font-size="40" font-weight="600" fill="#eef3ff">${esc(clampText(m.text, 40))}</text>`
    );
    y += L.metaGap;
  }

  const highlights = (card.highlights || []).slice(0, L.maxHl);
  if (highlights.length) {
    y += 10;
    const boxH = 50 + highlights.length * L.rowGap;
    parts.push(`<rect x="60" y="${y}" width="${W - 120}" height="${boxH}" rx="36" fill="#ffffff"/>`);
    let hy = y + 25 + L.rowGap / 2 + 13;
    for (const h of highlights) {
      parts.push(`<circle cx="122" cy="${hy - 13}" r="20" fill="${brandColor}"/>`);
      parts.push(
        `<path d="M112 ${hy - 13} l7 7 l13 -14" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
      );
      parts.push(
        `<text x="160" y="${hy}" font-size="38" font-weight="600" fill="#0f172a">${esc(clampText(h, 40))}</text>`
      );
      hy += L.rowGap;
    }
    y += boxH;
  }
  return { parts, endY: y };
}

function iconPath(kind, cx, cy) {
  const s = `stroke="#1e293b" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  if (kind === "pin") {
    return `<path d="M${cx} ${cy + 11} c-7 -8 -10 -13 -10 -18 a10 10 0 0 1 20 0 c0 5 -3 10 -10 18z" ${s}/><circle cx="${cx}" cy="${cy - 7}" r="3" fill="#1e293b"/>`;
  }
  if (kind === "money") {
    return `<text x="${cx}" y="${cy + 10}" font-size="28" font-weight="800" fill="#1e293b" text-anchor="middle">$</text>`;
  }
  return `<rect x="${cx - 9}" y="${cy - 11}" width="18" height="22" rx="2" ${s}/><path d="M${cx - 4} ${cy - 5} h2 M${cx + 2} ${cy - 5} h2 M${cx - 4} ${cy + 1} h2 M${cx + 2} ${cy + 1} h2" ${s}/>`;
}

/**
 * Arte de achadinho (PNG 1080x1350): foto do produto em destaque, nome, preço e desconto.
 * Feita só com sharp, sem IA (não tem custo).
 */
export async function renderOfferCard(photo, offer, { brandName = "Achadinhos", brandColor = "#1f4fd8", label = "ACHADINHO" } = {}) {
  const c1 = shade(brandColor, -0.15);
  const c2 = shade(brandColor, -0.55);
  const accent = "#facc15";
  const BOX = { x: 90, y: 190, w: 900, h: 720 };
  const money = (v) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const titleLines = wrap(offer.product_name || "Oferta", 44, W - 180, 2);
  const titleY = BOX.y + BOX.h + 72;
  const price = offer.price != null ? `R$ ${money(offer.price)}` : "";
  const original = offer.original_price && offer.price && offer.original_price > offer.price ? `R$ ${money(offer.original_price)}` : "";
  const priceY = titleY + (titleLines.length - 1) * 52 + 150;
  const originalW = Math.round(original.length * 36 * 0.55);
  const discount = offer.discount_rate ? `-${offer.discount_rate}%` : "";
  const labelText = clampText(String(label).toUpperCase(), 20);
  const labelW = Math.max(240, Math.round(labelText.length * 23 + 90));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/>
      <stop offset="1" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="${W - 60}" cy="90" r="240" fill="#ffffff" opacity="0.06"/>
  <circle cx="40" cy="${H - 40}" r="160" fill="${accent}" opacity="0.10"/>
  <rect x="90" y="70" width="${labelW}" height="74" rx="37" fill="${accent}"/>
  <text x="${90 + labelW / 2}" y="120" font-size="34" font-weight="800" fill="#1e293b" text-anchor="middle" letter-spacing="3">${esc(labelText)}</text>
  <rect x="${BOX.x}" y="${BOX.y}" width="${BOX.w}" height="${BOX.h}" rx="44" fill="#ffffff"/>
  ${titleLines.map((line, i) => `<text x="${W / 2}" y="${titleY + i * 52}" font-size="44" font-weight="700" fill="#ffffff" text-anchor="middle">${esc(line)}</text>`).join("\n  ")}
  ${original ? `<text x="${W / 2}" y="${priceY - 92}" font-size="36" font-weight="600" fill="#ffffff" fill-opacity="0.75" text-anchor="middle">${esc(original)}</text>
  <line x1="${W / 2 - originalW / 2 - 6}" y1="${priceY - 104}" x2="${W / 2 + originalW / 2 + 6}" y2="${priceY - 104}" stroke="#ffffff" stroke-opacity="0.85" stroke-width="4"/>` : ""}
  ${price ? `<text x="${W / 2}" y="${priceY}" font-size="96" font-weight="800" fill="${accent}" text-anchor="middle" letter-spacing="-1">${esc(price)}</text>` : ""}
  <text x="${W / 2}" y="${H - 42}" font-size="32" font-weight="700" fill="#ffffff" fill-opacity="0.9" text-anchor="middle" letter-spacing="1">${esc(brandName)}</text>
</svg>`;

  const pad = 40;
  const product = await sharp(photo)
    .rotate()
    .resize({ width: BOX.w - pad * 2, height: BOX.h - pad * 2, fit: "contain", background: "#ffffff" })
    .flatten({ background: "#ffffff" })
    .png()
    .toBuffer();
  const base = await sharp(Buffer.from(svg)).png().toBuffer();
  // A foto entra por baixo do selo de desconto: monta em duas camadas.
  const withPhoto = await sharp(base).composite([{ input: product, left: BOX.x + pad, top: BOX.y + pad }]).png().toBuffer();
  if (!discount) return withPhoto;
  const badge = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="${FONT}">
    <circle cx="${BOX.x + BOX.w - 20}" cy="${BOX.y + 20}" r="86" fill="#dc2626"/>
    <text x="${BOX.x + BOX.w - 20}" y="${BOX.y + 36}" font-size="48" font-weight="800" fill="#ffffff" text-anchor="middle">${esc(discount)}</text>
  </svg>`);
  return sharp(withPhoto).composite([{ input: badge, left: 0, top: 0 }]).png().toBuffer();
}
