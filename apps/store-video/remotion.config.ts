/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setVideoImageFormat("png");
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);
Config.setCodec("h264");
// App Store Connect's browser upload takes at most 10 MB per video: ~4.5 Mbit/s keeps a 15 s 4K clip near 8.5 MB.
Config.setVideoBitrate("4.5M");
Config.setPixelFormat("yuv420p");
// Keep the load down on a laptop; raise with --concurrency on a bigger machine.
Config.setConcurrency(2);
// Use the installed Chrome instead of downloading Chrome Headless Shell.
// Override with REMOTION_CHROME=/path/to/chrome.
Config.setBrowserExecutable(
  process.env.REMOTION_CHROME ??
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
);
