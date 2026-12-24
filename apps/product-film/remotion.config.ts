import { Config } from "@remotion/cli/config";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

Config.setVideoImageFormat("png");
Config.setOverwriteOutput(true);
Config.setPixelFormat("yuv420p");
Config.setColorSpace("bt709");
// Keep the load down on a laptop; raise with --concurrency on a bigger machine.
Config.setConcurrency(2);
// Never download a browser. Google Chrome sometimes tiles the first screenshot
// of a tab, so a headless shell that is already on the disk is preferred.
const shell = join(
  homedir(),
  "Library/Caches/ms-playwright/chromium_headless_shell-1194/chrome-mac/headless_shell",
);
Config.setBrowserExecutable(
  process.env.REMOTION_CHROME ??
    (existsSync(shell)
      ? shell
      : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
);
