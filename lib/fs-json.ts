import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

export async function ensureDir(dir: string) {
  await mkdir(dir, { recursive: true });
}

export async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return fallback;
    }
    throw error;
  }
}

export async function writeJson(filePath: string, data: unknown) {
  await ensureDir(path.dirname(filePath));
  await writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

export function slugify(input: string) {
  const slug = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9一-龥]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "novel";
}

export function countWords(text: string) {
  const chineseChars = text.match(/[一-龥]/g)?.length ?? 0;
  const latinWords = text.match(/[a-zA-Z0-9]+/g)?.length ?? 0;
  return chineseChars + latinWords;
}
