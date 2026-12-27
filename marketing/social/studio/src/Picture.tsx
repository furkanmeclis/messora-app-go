import React from "react";
import { design, words, type SetName } from "./content";
import { useFonts } from "./fonts";
import { Slide } from "./slides";

export type PictureProps = { set: SetName; id: string; page: number; lang: string; w: number; h: number };

/** One finished image: a post or a slide of a carousel, a story, an ad, the cover of a reel. */
export const Picture: React.FC<PictureProps> = ({ set, id, page, lang }) => {
  const ready = useFonts();
  if (!ready) return null;
  const d = design(set, id, set === "reels");
  const piece = words(lang, set, id);
  const t = set === "ads" ? piece.image! : piece.slides[page]!;
  if (!d[page] || !t) throw new Error(`${set}/${id} has no page ${page + 1} in "${lang}"`);
  return <Slide d={d[page]} t={t} kind={set === "posts" ? "feed" : set === "stories" ? "story" : set === "reels" ? "reel" : "ad"} lang={lang} page={page} pages={set === "posts" ? d.length : 1} />;
};
