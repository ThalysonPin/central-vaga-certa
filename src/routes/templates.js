import { Router } from "express";
import { listTemplates, getTemplate, saveTemplate, deleteTemplate } from "../templates.js";

// Modelos de prompt para gerar imagens (OpenAI) e descrições (Claude)
const router = Router();

router.get("/templates", (req, res) => res.json(listTemplates(req.query.type)));

router.get("/templates/:id", (req, res) => {
  const t = getTemplate(req.params.id);
  if (!t) return res.status(404).json({ error: "Modelo não encontrado." });
  res.json(t);
});

router.post("/templates", (req, res) => res.status(201).json(saveTemplate(req.body || {})));

router.put("/templates/:id", (req, res) => res.json(saveTemplate(req.body || {}, Number(req.params.id))));

router.delete("/templates/:id", (req, res) => {
  deleteTemplate(req.params.id);
  res.json({ ok: true });
});

export default router;
