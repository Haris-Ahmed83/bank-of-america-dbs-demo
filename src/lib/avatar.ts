import { promises as fs } from "fs";
import path from "path";

export const AVATAR_DIR = path.join(process.cwd(), ".data", "uploads", "avatars");
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2MB

const extByMime: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function avatarUrlFor(userId: string, version?: number | Date) {
  const v = version ? new Date(version).getTime() : "";
  return `/api/users/${userId}/avatar${v ? `?v=${v}` : ""}`;
}

export function validateAvatar(file: File): { ok: true; ext: string } | { ok: false; reason: string } {
  if (file.size === 0) return { ok: false, reason: "Please choose a valid photo." };
  if (file.size > MAX_AVATAR_BYTES) return { ok: false, reason: "Profile photo must be 2MB or smaller." };
  const ext = extByMime[file.type.toLowerCase()];
  if (!ext) return { ok: false, reason: "Only JPG, PNG, WEBP or GIF images are allowed." };
  return { ok: true, ext };
}

export function avatarExtension(filePath: string) {
  return path.extname(filePath).replace(".", "").toLowerCase();
}

export function avatarContentType(filePath: string) {
  const ext = avatarExtension(filePath);
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "image/jpeg";
}

export function isInsideAvatarDir(filePath: string) {
  const full = path.resolve(filePath);
  const base = path.resolve(AVATAR_DIR);
  return full.startsWith(base + path.sep);
}

export async function storeAvatar(userId: string, file: File) {
  const check = validateAvatar(file);
  if (!check.ok) throw new Error(check.reason);
  await fs.mkdir(AVATAR_DIR, { recursive: true });
  const safeSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const name = `${userId}_${safeSuffix}.${check.ext}`;
  const fullPath = path.join(AVATAR_DIR, name);
  await fs.writeFile(fullPath, Buffer.from(await file.arrayBuffer()));
  return fullPath;
}

export async function deleteAvatarFile(filePath?: string | null) {
  if (!filePath || !isInsideAvatarDir(filePath)) return;
  try {
    await fs.unlink(path.resolve(filePath));
  } catch {
    // ignore missing/old files
  }
}

export async function readAvatarFile(filePath: string) {
  if (!isInsideAvatarDir(filePath)) throw new Error("Invalid file");
  return fs.readFile(path.resolve(filePath));
}
