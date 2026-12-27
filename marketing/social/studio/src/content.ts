import type { Design, Words } from "./slides";
import ads from "./data/ads.json";
import posts from "./data/posts.json";
import reels from "./data/reels.json";
import stories from "./data/stories.json";

/** posts and reels are the feed, stories run beside it, ads are paid. */
export type SetName = "posts" | "stories" | "reels" | "ads";
export type Scene = Design & { sec?: number };
export interface Piece { slides: Words[]; image?: Words }

interface Context { keys(): string[]; (key: string): unknown }
declare const require: { context(dir: string, deep: boolean, match: RegExp): Context };
const files = require.context("../../texts", true, /\.json$/);

/** Every language is a folder in marketing/social/texts; a new one needs no change here. */
export const words = (lang: string, set: SetName, id: string): Piece => {
  const key = `./${lang}/${set}.json`;
  if (!files.keys().includes(key)) throw new Error(`There is no texts/${lang}/${set}.json`);
  const piece = (files(key) as Record<string, Piece>)[id];
  if (!piece) throw new Error(`texts/${lang}/${set}.json has no "${id}"`);
  return piece;
};

const designs = { posts, stories, reels, ads: {} } as unknown as Record<SetName, Record<string, Scene[]>>;
const adDesigns = ads as unknown as Record<string, { image: Design; video?: Scene[] }>;

export const design = (set: SetName, id: string, video: boolean): Scene[] => {
  const d = set === "ads" ? (video ? adDesigns[id]?.video : adDesigns[id] && [adDesigns[id].image]) : designs[set][id];
  if (!d) throw new Error(`src/data/${set}.json has no "${id}"`);
  return d;
};
