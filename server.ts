import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("dreams.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS dreams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    content TEXT,
    transcription TEXT,
    interpretation TEXT,
    image_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dream_id INTEGER,
    role TEXT,
    content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dream_id) REFERENCES dreams (id)
  );
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  // API Routes
  app.get("/api/dreams", (req, res) => {
    const dreams = db.prepare("SELECT * FROM dreams ORDER BY created_at DESC").all();
    res.json(dreams);
  });

  app.get("/api/dreams/:id", (req, res) => {
    const dream = db.prepare("SELECT * FROM dreams WHERE id = ?").get(req.params.id);
    if (!dream) return res.status(404).json({ error: "Dream not found" });
    const messages = db.prepare("SELECT * FROM chat_messages WHERE dream_id = ? ORDER BY created_at ASC").all(req.params.id);
    res.json({ ...dream, messages });
  });

  app.post("/api/dreams", (req, res) => {
    const { title, content, transcription, interpretation, image_url } = req.body;
    const info = db.prepare(
      "INSERT INTO dreams (title, content, transcription, interpretation, image_url) VALUES (?, ?, ?, ?, ?)"
    ).run(title, content, transcription, interpretation, image_url);
    res.json({ id: info.lastInsertRowid });
  });

  app.post("/api/dreams/:id/messages", (req, res) => {
    const { role, content } = req.body;
    const info = db.prepare(
      "INSERT INTO chat_messages (dream_id, role, content) VALUES (?, ?, ?)"
    ).run(req.params.id, role, content);
    res.json({ id: info.lastInsertRowid });
  });

  app.delete("/api/dreams/:id", (req, res) => {
    db.prepare("DELETE FROM chat_messages WHERE dream_id = ?").run(req.params.id);
    db.prepare("DELETE FROM dreams WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
