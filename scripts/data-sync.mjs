#!/usr/bin/env node
/**
 * SnapDeploy free-tier containers have no persistent disk: the filesystem
 * (SQLite DB + uploaded files) is wiped on wake, restart and redeploy.
 *
 * This helper keeps an encrypted copy of the database and uploads in a private
 * Hugging Face dataset and restores it before the app starts. The encryption key
 * is derived from AUTH_SECRET, so the remote snapshot is useless without it.
 *
 * Usage:
 *   node --experimental-sqlite scripts/data-sync.mjs restore
 *   node --experimental-sqlite scripts/data-sync.mjs watch
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const MODE = process.argv[2] || "watch";
const TOKEN = process.env.HF_TOKEN || "";
const REPO = process.env.HF_DATA_REPO || "Hariscool/bank-of-america-dbs-demo-data";
const SECRET = process.env.AUTH_SECRET || "";
const DATABASE_URL = process.env.DATABASE_URL || "file:/data/demo.db";
const APP_DIR = process.cwd();
const UPLOADS_DIR = path.join(APP_DIR, ".data", "uploads");
const STATE_DIR = path.join(os.tmpdir(), "dbs-data-sync");
const STATE_FILE = path.join(STATE_DIR, "last-content-sha");
const REMOTE_PATH = "snapshot.b64";
const POLL_MS = Number(process.env.DATA_SYNC_INTERVAL_MS || 5000);
const MAGIC = Buffer.from("DBSYNC1\n", "utf8");
const INTERVAL_MS = Number(process.env.DATA_SYNC_DEBOUNCE_MS || 1200);

function log(...args) {
  console.log(`[data-sync ${new Date().toISOString()}]`, ...args);
}

function resolveDbPath() {
  let raw = DATABASE_URL.replace(/^file:/, "").split("?")[0];
  try {
    raw = decodeURIComponent(raw);
  } catch {}
  if (path.isAbsolute(raw)) return raw;
  return path.resolve(APP_DIR, "prisma", raw);
}

function encryptionKey() {
  if (!SECRET) throw new Error("AUTH_SECRET is required for data sync encryption");
  return scryptSync(SECRET, "dbs-data-sync-v1", 32);
}

function encrypt(plain) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}

function decrypt(blob) {
  if (blob.length < MAGIC.length + 28 || !blob.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error("invalid snapshot header");
  }
  const iv = blob.subarray(MAGIC.length, MAGIC.length + 12);
  const tag = blob.subarray(MAGIC.length + 12, MAGIC.length + 28);
  const ciphertext = blob.subarray(MAGIC.length + 28);
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

async function hfFetch(pathname, init = {}) {
  const headers = { Authorization: `Bearer ${TOKEN}`, ...(init.headers || {}) };
  return fetch(`https://huggingface.co${pathname}`, { ...init, headers });
}

async function downloadSnapshot() {
  if (!TOKEN) {
    log("HF_TOKEN not set; starting with a fresh local database");
    return null;
  }
  const res = await hfFetch(`/datasets/${REPO}/resolve/main/${REMOTE_PATH}?download=true`, {
    headers: { "Cache-Control": "no-cache" },
  });
  if (res.status === 404) {
    log("no remote snapshot yet; starting fresh");
    return null;
  }
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
  const text = (await res.text()).trim();
  if (!text) return null;
  return Buffer.from(text, "base64");
}

async function uploadSnapshot(blob) {
  if (!TOKEN) return false;
  const body =
    JSON.stringify({
      key: "header",
      value: { summary: "Sync demo database snapshot", description: "Encrypted SQLite database and uploaded files" },
    }) +
    "\n" +
    JSON.stringify({
      key: "file",
      value: { path: REMOTE_PATH, content: blob.toString("base64") + "\n" },
    }) +
    "\n";
  const res = await hfFetch(`/api/datasets/${REPO}/commit/main`, {
    method: "POST",
    headers: { "Content-Type": "application/x-ndjson" },
    body,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    log(`upload failed: HTTP ${res.status} ${text.slice(0, 220)}`);
    return false;
  }
  return true;
}

function tarCreate(stagingDir, archivePath) {
  fs.rmSync(archivePath, { force: true });
  const r = spawnSync("tar", ["-czf", archivePath, "-C", stagingDir, "."], { encoding: "utf8" });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`tar create failed: ${(r.stderr || r.stdout || "").slice(0, 300)}`);
}

function tarExtract(archivePath, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const r = spawnSync("tar", ["-xzf", archivePath, "-C", destDir], { encoding: "utf8" });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`tar extract failed: ${(r.stderr || r.stdout || "").slice(0, 300)}`);
}

function snapshotDatabase(dbPath, destPath) {
  if (!fs.existsSync(dbPath)) return false;
  fs.rmSync(destPath, { force: true });
  const db = new DatabaseSync(dbPath);
  try {
    const escaped = destPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}'`);
  } finally {
    db.close();
  }
  return true;
}

function writeState(contentSha) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, contentSha);
}

function readState() {
  try {
    return fs.readFileSync(STATE_FILE, "utf8").trim();
  } catch {
    return "";
  }
}

async function restore() {
  const blob = await downloadSnapshot();
  if (!blob) return;
  const plain = decrypt(blob);
  fs.mkdirSync(STATE_DIR, { recursive: true });
  const archivePath = path.join(STATE_DIR, "restore.tar.gz");
  const extractDir = path.join(STATE_DIR, "restore");
  fs.writeFileSync(archivePath, plain);
  fs.rmSync(extractDir, { recursive: true, force: true });
  tarExtract(archivePath, extractDir);

  const dbSrc = path.join(extractDir, "demo.db");
  const dbDest = resolveDbPath();
  if (fs.existsSync(dbSrc)) {
    fs.mkdirSync(path.dirname(dbDest), { recursive: true });
    fs.copyFileSync(dbSrc, dbDest);
    for (const suffix of ["-wal", "-shm", "-journal"]) {
      try {
        fs.rmSync(dbDest + suffix, { force: true });
      } catch {}
    }
    log(`restored database -> ${dbDest}`);
  }

  const uploadsSrc = path.join(extractDir, "uploads");
  if (fs.existsSync(uploadsSrc)) {
    fs.mkdirSync(path.dirname(UPLOADS_DIR), { recursive: true });
    fs.rmSync(UPLOADS_DIR, { recursive: true, force: true });
    fs.cpSync(uploadsSrc, UPLOADS_DIR, { recursive: true, force: true });
    log("restored uploaded files");
  }

  writeState(sha256(plain));
  fs.rmSync(archivePath, { force: true });
  fs.rmSync(extractDir, { recursive: true, force: true });
  log("restore complete");
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else {
      try {
        const s = fs.statSync(full);
        out.push(`${full}|${s.size}|${s.mtimeMs}`);
      } catch {}
    }
  }
  return out;
}

function fingerprint() {
  const parts = [];
  const dbPath = resolveDbPath();
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    const p = dbPath + suffix;
    try {
      const s = fs.statSync(p);
      parts.push(`${suffix}:${s.size}:${s.mtimeMs}`);
    } catch {
      parts.push(`${suffix}:missing`);
    }
  }
  parts.push(...walkFiles(UPLOADS_DIR).sort());
  return createHash("sha1").update(parts.join("\n")).digest("hex");
}

async function syncOnce(reason) {
  const dbPath = resolveDbPath();
  const stagingDir = path.join(STATE_DIR, "staging");
  const archivePath = path.join(STATE_DIR, "snapshot.tar.gz");
  fs.rmSync(stagingDir, { recursive: true, force: true });
  fs.mkdirSync(stagingDir, { recursive: true });
  fs.mkdirSync(STATE_DIR, { recursive: true });

  let hasDb = false;
  if (fs.existsSync(dbPath)) {
    try {
      hasDb = snapshotDatabase(dbPath, path.join(stagingDir, "demo.db"));
    } catch (e) {
      log("database snapshot failed:", e.message);
    }
  }
  const hasUploads = fs.existsSync(UPLOADS_DIR) && walkFiles(UPLOADS_DIR).length > 0;
  if (hasUploads) {
    fs.cpSync(UPLOADS_DIR, path.join(stagingDir, "uploads"), { recursive: true, force: true });
  }
  if (!hasDb && !hasUploads) return true;

  tarCreate(stagingDir, archivePath);
  const plain = fs.readFileSync(archivePath);
  const contentSha = sha256(plain);
  const last = readState();
  if (last && last === contentSha) {
    fs.rmSync(archivePath, { force: true });
    fs.rmSync(stagingDir, { recursive: true, force: true });
    return true;
  }

  const blob = encrypt(plain);
  const ok = await uploadSnapshot(blob);
  fs.rmSync(archivePath, { force: true });
  fs.rmSync(stagingDir, { recursive: true, force: true });
  if (ok) {
    writeState(contentSha);
    log(`snapshot uploaded (${blob.length} bytes, ${reason})`);
  }
  return ok;
}

async function watch() {
  if (!TOKEN) {
    log("HF_TOKEN not set; persistence sync disabled");
    return;
  }
  log(`persistence sync enabled -> private dataset ${REPO}`);
  let lastFp = "";
  let lastAttempt = 0;
  let running = false;
  let stopping = false;

  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    try {
      if (!running) {
        const fp = fingerprint();
        if (fp && fp !== lastFp) await syncOnce("shutdown");
      }
    } catch (e) {
      log("shutdown sync failed:", e.message);
    }
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  while (!stopping) {
    let fp = "";
    try {
      fp = fingerprint();
    } catch (e) {
      log("fingerprint error:", e.message);
    }
    const due = Boolean(fp) && fp !== lastFp && !running && Date.now() - lastAttempt >= INTERVAL_MS;
    if (due) {
      running = true;
      lastAttempt = Date.now();
      try {
        const ok = await syncOnce("change");
        if (ok) lastFp = fp;
      } catch (e) {
        log("sync error:", e.message);
      } finally {
        running = false;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

async function main() {
  if (MODE === "restore") {
    try {
      await restore();
    } catch (e) {
      log("restore skipped:", e.message);
    }
    process.exit(0);
  }
  if (MODE === "watch") {
    try {
      await watch();
    } catch (e) {
      log("watch stopped:", e.message);
      process.exit(1);
    }
    return;
  }
  console.error("Usage: node scripts/data-sync.mjs <restore|watch>");
  process.exit(2);
}

main();
