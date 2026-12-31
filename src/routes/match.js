import { Router } from "express";
import { db } from "../db.js";
import { matchStats } from "../match.js";

const router = Router();

router.get("/match/stats", (req, res) => res.json(matchStats(req.admin.id, String(req.query.tz || ""))));

router.put("/match/goal", (req, res) => {
  const goal = Math.round(Number(req.body?.goal));
  if (!(goal >= 1 && goal <= 200)) return res.status(400).json({ error: "A meta deve ficar entre 1 e 200 vagas por dia." });
  db.prepare("UPDATE admins SET match_goal = ? WHERE id = ?").run(goal, req.admin.id);
  res.json({ goal });
});

export default router;
