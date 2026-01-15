const express = require("express");
const path = require("path");
const Database = require("better-sqlite3");

const app = express();
app.use(express.json());
app.use(express.static("public"));

const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "secret_key_123";


/* ---------------- DATABASE ---------------- */

const db = new Database("urls.db");

db.prepare(`
  CREATE TABLE IF NOT EXISTS urls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    original_url TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`).run();

/* ---------------- UTILS ---------------- */

function generateCode(length = 6) {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let result = "";
    for (let i = 0; i < length; i++) {
        result += chars[Math.floor(Math.random() * chars.length)];
    }
    return result;
}

function isValidUrl(url) {
    try {
        new URL(url);
        return true;
    } catch {
        return false;
    }
}

/* ---------------- ROUTES ---------------- */

/**
 * Create short URL
 */
app.post("/shorten", (req, res) => {
    const { url } = req.body;

    if (!url || !isValidUrl(url)) {
        console.log(`Invalid URL submitted: ${url}`);
        return res.status(400).json({ error: "Invalid URL" });
    }

    let code;
    do {
        code = generateCode();
    } while (
        db.prepare("SELECT 1 FROM urls WHERE code = ?").get(code)
    );

    db.prepare(
        "INSERT INTO urls (code, original_url) VALUES (?, ?)"
    ).run(code, url);

    const baseUrl = req.protocol + "://" + req.get("host");
    console.log(`Shortened url: ${url} to ${baseUrl}/${code}`);

    res.json({
        shortUrl: `${baseUrl}/${code}`
    });

});

/**
 * Redirect
 */
app.get("/:code", (req, res) => {
    const row = db
        .prepare("SELECT original_url FROM urls WHERE code = ?")
        .get(req.params.code);

    if (!row) {
        return res.status(404).send("Short URL not found");
    }

    console.log(`Received code: ${req.params.code}. Redirecting to: ${row.original_url}`);
    res.redirect(302, row.original_url);
});

app.delete("/admin/urls/:code", (req, res) => {
  const token = req.headers["x-admin-token"];

  if (token !== ADMIN_TOKEN) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const result = db
    .prepare("DELETE FROM urls WHERE code = ?")
    .run(req.params.code);

  if (result.changes === 0) {
    return res.status(404).json({ error: "Not found" });
  }

  console.log(`Deleted short URL with code: ${req.params.code}`);

  res.json({ success: true });
});


/* ---------------- START SERVER ---------------- */

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
