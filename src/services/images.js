import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { UPLOAD_DIR } from "../config.js";

const SAFE_NAME = /^[a-f0-9]{32}\.jpg$/;

/** Normaliza qualquer imagem para JPEG (máx. 1600px) e salva na pasta de uploads. */
export async function saveImage(buffer) {
  const name = `${crypto.randomBytes(16).toString("hex")}.jpg`;
  await sharp(buffer)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 88, mozjpeg: true })
    .toFile(path.join(UPLOAD_DIR, name));
  return name;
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
    db.prepare("SELECT 1 FROM posts WHERE image = ? LIMIT 1").get(name);
  if (used) return;
  const full = imagePath(name);
  if (full) fs.unlinkSync(full);
}
