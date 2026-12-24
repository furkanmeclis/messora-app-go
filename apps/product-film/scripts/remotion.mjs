// Runs the Remotion CLI and ffmpeg, one process at a time and at low priority.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const LANGS = ["tr", "en", "de", "fr", "it", "es"];
export const COMPOSITION = "ProductFilm";

export function run(command, args) {
  const result = spawnSync("nice", ["-n", "15", command, ...args], { cwd: ROOT, stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.slice(0, 3).join(" ")} failed (${result.status ?? result.signal})`);
  }
}

export const remotion = (...args) => run(join(ROOT, "node_modules", ".bin", "remotion"), args);

const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
/** The system's ffmpeg, or the one that comes with Remotion. */
export const ffmpeg = (...args) =>
  hasFfmpeg ? run("ffmpeg", ["-v", "error", "-y", ...args]) : remotion("ffmpeg", "-v", "error", "-y", ...args);

export function languages(argument) {
  if (argument === "all") return LANGS;
  const list = (argument ?? "").split(",").filter(Boolean);
  if (list.length === 0 || list.some((l) => !LANGS.includes(l))) {
    throw new Error(`Name a language (${LANGS.join(", ")}) or "all".`);
  }
  return list;
}
