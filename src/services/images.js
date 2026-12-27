import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { UPLOAD_DIR } from "../config.js";

const SAFE_NAME = /^[a-f0-9]{32}\.jpg$/;

const MAX_SIDE = 1600;

/** Normaliza qualquer imagem para JPEG (máx. 1600px) e salva na pasta de uploads. */
export async function saveImage(buffer, { quality = 88 } = {}) {
  const name = `${crypto.randomBytes(16).toString("hex")}.jpg`;
  await sharp(buffer)
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality, mozjpeg: true })
    .toFile(path.join(UPLOAD_DIR, name));
  return name;
}

export async function imageSize(buffer) {
  const { width = 0, height = 0 } = await sharp(buffer).rotate().metadata();
  return { width, height };
}

/** Recorta um pedaço da imagem (em pixels). Falha se ele não couber nela. */
export function cropBuffer(buffer, { left, top, width, height }) {
  return sharp(buffer).extract({ left, top, width, height }).toBuffer();
}

/**
 * Melhora imagens fracas sem IA: amplia com Lanczos, corrige contraste/níveis,
 * realça cores levemente e aplica nitidez. Não altera o conteúdo (o texto da vaga fica intacto).
 */
export async function enhanceBuffer(buffer) {
  const { width, height } = await imageSize(buffer);
  const longest = Math.max(width, height) || MAX_SIDE;
  const target = Math.min(MAX_SIDE, Math.max(longest, Math.min(longest * 2, MAX_SIDE)));
  const scale = target / longest;
  return sharp(buffer)
    .rotate()
    .flatten({ background: "#ffffff" })
    .resize({
      width: Math.round(width * scale),
      height: Math.round(height * scale),
      kernel: "lanczos3",
    })
    .normalise({ lower: 1, upper: 99 })
    .modulate({ saturation: 1.08 })
    .sharpen({ sigma: scale > 1.4 ? 1.4 : 1, m1: 0.6, m2: 2.5 })
    .jpeg({ quality: 94, mozjpeg: true })
    .toBuffer();
}

const HASH_SIDE = 16; // dHash 16x16 = 256 bits

/** Hash perceptual (dHash) para achar a mesma arte repostada por perfis diferentes. */
export async function imageHash(buffer) {
  const w = HASH_SIDE + 1;
  const data = await sharp(buffer).rotate().flatten({ background: "#ffffff" }).grayscale()
    .resize(w, HASH_SIDE, { fit: "fill" }).raw().toBuffer();
  let bits = 0n;
  for (let y = 0; y < HASH_SIDE; y++) {
    for (let x = 0; x < HASH_SIDE; x++) {
      bits = (bits << 1n) | (data[y * w + x] > data[y * w + x + 1] ? 1n : 0n);
    }
  }
  return bits.toString(16).padStart((HASH_SIDE * HASH_SIDE) / 4, "0");
}

export function hashDistance(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

/** Diferença média de pixels (0–255) entre duas imagens reduzidas; usada para confirmar semelhança. */
export async function pixelDifference(a, b) {
  const thumb = (buf) =>
    sharp(buf).rotate().flatten({ background: "#ffffff" }).grayscale().resize(96, 120, { fit: "fill" }).blur(0.8).raw().toBuffer();
  const [ta, tb] = await Promise.all([thumb(a), thumb(b)]);
  let sum = 0;
  for (let i = 0; i < ta.length; i++) sum += Math.abs(ta[i] - tb[i]);
  return sum / ta.length;
}

export function readImageBuffer(name) {
  const full = imagePath(name);
  return full ? fs.readFileSync(full) : null;
}

export function imagePath(name) {
  if (!name || !SAFE_NAME.test(name)) return null;
  const full = path.join(UPLOAD_DIR, name);
  return fs.existsSync(full) ? full : null;
}

export function readImageBase64(name) {
  const full = imagePath(name);
  if (!full) return null;
  return fs.readFileSync(full).toString("base64");
}

/** Remove a imagem se nenhuma vaga ou publicação ainda a referencia. */
export function deleteImageIfUnused(db, name) {
  if (!name) return;
  const used =
    db.prepare("SELECT 1 FROM jobs WHERE image = ? LIMIT 1").get(name) ||
    db.prepare("SELECT 1 FROM posts WHERE image = ? LIMIT 1").get(name) ||
    db.prepare("SELECT 1 FROM offers WHERE photo = ? LIMIT 1").get(name) ||
    db.prepare("SELECT 1 FROM prompt_templates WHERE reference_image = ? LIMIT 1").get(name);
  if (used) return;
  const full = imagePath(name);
  if (full) fs.unlinkSync(full);
}
