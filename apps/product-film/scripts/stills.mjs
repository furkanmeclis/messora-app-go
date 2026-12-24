// Stills of the film: npm run stills -- tr 100,240 [folder] [scale]
import { join } from "node:path";
import { COMPOSITION, ROOT, languages, remotion } from "./remotion.mjs";

const [lang, frames = "0,100,232,350,420,460,612,740", folder = join(ROOT, "out", "stills"), scale = "1"] =
  process.argv.slice(2);

for (const l of languages(lang)) {
  remotion(
    "render",
    COMPOSITION,
    join(folder, l),
    "--sequence",
    `--frames=${frames}`,
    "--image-format=png",
    `--scale=${scale}`,
    `--props=${JSON.stringify({ lang: l })}`,
    "--concurrency=2",
    "--log=error",
  );
}
