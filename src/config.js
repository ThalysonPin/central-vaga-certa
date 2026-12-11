import "dotenv/config";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = path.resolve(here, "..");
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT_DIR, "data"));
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
// Mídias preparadas para o Instagram (a Meta baixa daqui por um link público e temporário)
export const MEDIA_DIR = path.join(DATA_DIR, "media");
export const PUBLIC_DIR = path.join(ROOT_DIR, "public");

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(MEDIA_DIR, { recursive: true });

export const PORT = Number(process.env.PORT || 3000);
export const APP_NAME = "Central Vaga Certa";

// Sessão de login dos administradores
export const SESSION_DAYS = Number(process.env.SESSION_DAYS || 7);
export const COOKIE_SECURE = process.env.COOKIE_SECURE === "true";

// Intervalo do agendador (segundos) e pausa entre envios para grupos diferentes (ms)
export const SCHEDULER_INTERVAL_SECONDS = Number(process.env.SCHEDULER_INTERVAL_SECONDS || 20);
export const SEND_DELAY_MS = Number(process.env.SEND_DELAY_MS || 3000);

export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
