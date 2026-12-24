// Renders the film: npm run render -- tr   or   npm run render:all
// The pictures are rendered once per language; every delivered file is made from that master.
import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { COMPOSITION, ROOT, ffmpeg, languages, remotion } from "./remotion.mjs";

const TARGET =
    process.env.FILM_OUT ??
    join(homedir(), "Documents", "Messora", "video", "product-film");
const POSTER_FRAME = 470;
const BT709 = [
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-colorspace",
    "bt709",
];
const h264 = (crf) => [
    ..."-c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -threads 4".split(
        " ",
    ),
    "-crf",
    String(crf),
    ...BT709,
    "-movflags",
    "+faststart",
];

for (const lang of languages(process.argv[2])) {
    const work = join(ROOT, "out", "work", lang);
    mkdirSync(work, { recursive: true });
    mkdirSync(TARGET, { recursive: true });
    const master = join(work, "master.mp4");
    const sound = join(work, "sound.wav");
    const file = (suffix) =>
        join(TARGET, `messora-product-film-${lang}${suffix}`);
    const props = `--props=${JSON.stringify({ lang })}`;
    const common = [props, "--concurrency=2", "--log=error"];

    remotion(
        "render",
        COMPOSITION,
        master,
        "--codec=h264",
        "--crf=6",
        "--muted",
        ...common,
    );
    remotion("render", COMPOSITION, sound, "--codec=wav", ...common);

    ffmpeg("-i", master, "-an", ...h264(20.5), file("-1080p-muted.mp4"));
    ffmpeg(
        "-i",
        file("-1080p-muted.mp4"),
        "-i",
        sound,
        "-map",
        "0:v",
        "-map",
        "1:a",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-shortest",
        "-movflags",
        "+faststart",
        file("-1080p-music.mp4"),
    );
    ffmpeg(
        "-i",
        master,
        "-an",
        "-vf",
        "scale=1280:720:flags=lanczos",
        ...h264(21),
        file("-720p-muted.mp4"),
    );
    ffmpeg(
        "-i",
        master,
        "-an",
        "-c:v",
        "libvpx-vp9",
        "-crf",
        "31",
        "-b:v",
        "0",
        "-row-mt",
        "1",
        "-threads",
        "4",
        "-cpu-used",
        "2",
        "-pix_fmt",
        "yuv420p",
        ...BT709,
        file("-1080p-muted.webm"),
    );
    ffmpeg(
        "-i",
        master,
        "-vf",
        `select=eq(n\\,${POSTER_FRAME})`,
        "-frames:v",
        "1",
        "-q:v",
        "2",
        file("-poster.jpg"),
    );

    rmSync(work, { recursive: true, force: true });
    for (const suffix of [
        "-1080p-muted.mp4",
        "-1080p-music.mp4",
        "-720p-muted.mp4",
        "-1080p-muted.webm",
        "-poster.jpg",
    ]) {
        if (existsSync(file(suffix)))
            console.log(
                `${(statSync(file(suffix)).size / 1e6).toFixed(2)} MB  ${file(suffix)}`,
            );
    }
}
