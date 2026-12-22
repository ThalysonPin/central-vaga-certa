import dns from "node:dns/promises";
import net from "node:net";
import { imageHash, hashDistance, pixelDifference, imageSize } from "./images.js";

/**
 * Obtém a imagem de uma vaga captada. O link recebido costuma ser uma PÁGINA (ex.: a foto no
 * Facebook), não o arquivo. Usa só o que é público, sem login:
 *   1. o próprio link, se for um arquivo de imagem ou uma página que mostra a imagem;
 *   2. a imagem de prévia (og:image) do post original;
 *   3. a versão de incorporação oficial do Facebook (menor, mas é exatamente a foto do link).
 * Posts de grupos fechados e perfis privados não têm versão pública: aí devolve null.
 */

const USER_AGENT = "LinkPreview/1.0";
const IMAGE_MAX_BYTES = 15 * 1024 * 1024;
const HTML_MAX_BYTES = 6 * 1024 * 1024;
const PAGE_TIMEOUT_MS = 10_000;
const TOTAL_TIMEOUT_MS = 20_000; // menor que o tempo limite do nó do n8n (30s)
const MAX_REDIRECTS = 5;

// Os links vêm de posts de terceiros: nunca acessar endereços da rede interna do servidor.
const blocked = new net.BlockList();
for (const [ip, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
]) blocked.addSubnet(ip, bits, "ipv4");
for (const [ip, bits] of [["::", 127], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]]) blocked.addSubnet(ip, bits, "ipv6");

export function isPrivateAddress(address) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  const ip = mapped || address;
  return blocked.check(ip, net.isIPv6(ip) ? "ipv6" : "ipv4");
}

async function assertPublic(url) {
  const { protocol, hostname } = new URL(url);
  if (!/^https?:$/.test(protocol)) throw new Error("Endereço inválido.");
  const host = hostname.replace(/^\[|\]$/g, "");
  const list = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!list.length || list.some((a) => isPrivateAddress(a.address))) throw new Error("Endereço interno não permitido.");
}

async function readCapped(res, max) {
  if (Number(res.headers.get("content-length") || 0) > max) return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > max) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Acessa um endereço público seguindo os redirecionamentos (cada um também é conferido). */
async function fetchPublic(url, signal) {
  let current = url;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    await assertPublic(current);
    const res = await fetch(current, {
      signal,
      redirect: "manual",
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,image/*;q=0.9,*/*;q=0.5", "Accept-Language": "pt-BR,pt;q=0.9" },
    });
    const next = res.status >= 300 && res.status < 400 && res.headers.get("location");
    if (!next) return { res, url: current };
    await res.body?.cancel();
    current = new URL(next, current).href;
  }
  return null;
}

/** Baixa um endereço público. Retorna { image } ou { html }, ou null se não servir. */
async function load(url, signal) {
  try {
    const found = await fetchPublic(url, signal);
    if (found) {
      const { res } = found;
      const type = res.headers.get("content-type") || "";
      if (res.ok && type.startsWith("image/") && !type.includes("svg")) {
        const image = await readCapped(res, IMAGE_MAX_BYTES);
        return image?.length ? { image } : null;
      }
      if (res.ok && type.includes("html")) {
        const body = await readCapped(res, HTML_MAX_BYTES);
        return body ? { html: body.toString("utf8") } : null;
      }
      await res.body?.cancel();
      return null;
    }
  } catch (err) {
    console.warn(`[imagem] ${new URL(url).hostname}: ${err.message}`);
  }
  return null;
}

/** Baixa uma imagem pública pelo endereço direto (ex.: foto de produto no site da loja). */
export async function downloadPublicImage(url) {
  return (await load(url, AbortSignal.timeout(TOTAL_TIMEOUT_MS)))?.image || null;
}

/** Página pública de uma loja: { status, url (depois dos redirecionamentos), html } ou null se não respondeu. */
export async function loadPublicPage(url) {
  try {
    const found = await fetchPublic(url, AbortSignal.timeout(PAGE_TIMEOUT_MS));
    if (!found) return null;
    const { res } = found;
    const type = res.headers.get("content-type") || "";
    const page = { status: res.status, url: found.url, html: "" };
    if (!res.ok || !type.includes("html")) {
      await res.body?.cancel();
      return page;
    }
    const body = await readCapped(res, HTML_MAX_BYTES);
    if (body) {
      const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(body.subarray(0, 4096).toString("latin1"))?.[1] || "utf-8";
      try {
        page.html = new TextDecoder(charset).decode(body);
      } catch {
        page.html = body.toString("utf8");
      }
    }
    return page;
  } catch {
    return null;
  }
}

const ENTITIES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
const decode = (s) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : ENTITIES[name] ?? all
  );
const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return m ? decode(m[1] ?? m[2]) : null;
};

const isFacebook = (url) => /(^|\.)(facebook|fb)\.com$/i.test(new URL(url).hostname);
const isFacebookPhotoPage = (url) => isFacebook(url) && /^\/(photo\.php|photo\/?$|[^/]+\/photos\/)/i.test(new URL(url).pathname);
// No CDN do Facebook, "-6" no caminho são fotos publicadas; "-1" são fotos de perfil.
const isFacebookPhoto = (src) => /^https:\/\/scontent[^/]*\.fbcdn\.net\/[^?]*\/t\d+\.\d+-6\//i.test(src);
const isProfilePicture = (src) => /\.fbcdn\.net\/(?:[^?]*\/t\d+\.\d+-1\/|rsrc\.php)/i.test(src);

/** Endereço da imagem principal de uma página. */
export function imageFromHtml(html, pageUrl) {
  const abs = (src) => {
    try { return new URL(src, pageUrl).href; } catch { return null; }
  };
  if (isFacebookPhotoPage(pageUrl)) {
    for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
      const href = attr(tag, "as") === "image" && attr(tag, "href");
      if (href && isFacebookPhoto(href)) return href; // a foto em tamanho cheio
    }
  }
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!/^(og:image(:secure_url)?|twitter:image)$/i.test(attr(tag, "property") || attr(tag, "name") || "")) continue;
    const src = abs(attr(tag, "content") || "");
    if (src && /^https?:/.test(src) && !isProfilePicture(src)) return src;
  }
  return null;
}

/** Endereço da foto na versão de incorporação do Facebook. */
export function imageFromEmbed(html) {
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    const src = attr(tag, "src");
    if (src && isFacebookPhoto(src)) return src;
  }
  return null;
}

async function fromPage(url, signal) {
  const page = await load(url, signal);
  if (!page || page.image) return page?.image || null;
  const src = imageFromHtml(page.html, url);
  return src ? (await load(src, signal))?.image || null : null;
}

async function fromEmbed(url, signal) {
  const page = await load(`https://www.facebook.com/plugins/post.php?show_text=false&href=${encodeURIComponent(url)}`, signal);
  const src = page?.html ? imageFromEmbed(page.html) : null;
  return src ? (await load(src, signal))?.image || null : null;
}

async function samePicture(a, b) {
  const [ha, hb] = await Promise.all([imageHash(a), imageHash(b)]);
  return hashDistance(ha, hb) <= 40 && (await pixelDifference(a, b)) <= 15;
}

/** Busca a imagem da vaga a partir do link da imagem e do link do post. Retorna Buffer ou null. */
export async function findJobImage(imageUrl, postUrl) {
  if (!imageUrl) return null;
  const signal = AbortSignal.timeout(TOTAL_TIMEOUT_MS);
  const valid = async (buf) => (buf && (await imageSize(buf).then((s) => s.width >= 100 && s.height >= 100, () => false)) ? buf : null);

  const direct = await valid(await fromPage(imageUrl, signal));
  if (direct) return direct;

  const [post, exact] = await Promise.all([
    postUrl && postUrl !== imageUrl && isFacebook(postUrl) ? fromPage(postUrl, signal).then(valid) : null,
    isFacebook(imageUrl) ? fromEmbed(imageUrl, signal).then(valid) : null,
  ]);
  if (!post || !exact) return post || exact;
  // O post pode ter várias fotos (uma por vaga): a do post, que é maior, só vale se for a mesma do link.
  return (await samePicture(post, exact).catch(() => false)) ? post : exact;
}
