import { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";

const LATIN =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
const LATIN_EXT =
  "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF";

/** The website's own font files (SIL OFL 1.1). */
const faces = [
  ["Inter", "inter", "400"],
  ["Inter", "inter", "600"],
  ["Jakarta", "jakarta", "700"],
  ["Jakarta", "jakarta", "800"],
] as const;

let loading: Promise<unknown> | null = null;

const load = () => {
  loading ??= Promise.all(
    faces.flatMap(([family, file, weight]) =>
      [
        ["latin", LATIN],
        ["latin-ext", LATIN_EXT],
      ].map(async ([subset, unicodeRange]) => {
        const face = new FontFace(
          family,
          `url(${staticFile(`fonts/${file}-${subset}-${weight}.woff2`)}) format("woff2")`,
          { weight, unicodeRange },
        );
        document.fonts.add(await face.load());
      }),
    ),
  );
  return loading;
};

/** True once the fonts are in; text is measured, so nothing may be laid out before. */
export const useFonts = () => {
  const [handle] = useState(() => delayRender("Loading fonts"));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    load()
      .then(() => {
        setReady(true);
        continueRender(handle);
      })
      .catch((error: unknown) => cancelRender(error));
  }, [handle]);
  return ready;
};
