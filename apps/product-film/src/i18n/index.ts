import { z } from "zod";
import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { it } from "./it";
import { tr } from "./tr";
import { LANGS, type Dictionary, type Lang } from "./types";

export { LANGS };
export type { Dictionary, Lang };

export const langSchema = z.enum(LANGS);

const dictionaries: Record<Lang, Dictionary> = { tr, en, de, fr, it, es };

/** The texts of a language with its number, currency and time formats. */
export const localize = (lang: Lang) => {
  const t = dictionaries[lang];
  const number = new Intl.NumberFormat(t.intl, { useGrouping: "always" });
  const money = new Intl.NumberFormat(t.intl, {
    style: "currency",
    currency: t.currency,
    currencyDisplay: "narrowSymbol",
  });
  const time = new Intl.DateTimeFormat(t.intl, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });
  return {
    lang,
    t,
    number: (n: number) => number.format(n),
    money: (n: number) => money.format(n),
    time: (hour: number, minute: number) => time.format(Date.UTC(2026, 0, 1, hour, minute)),
    fill: (text: string, name: string) => text.replace("{name}", name),
  };
};

export type Localized = ReturnType<typeof localize>;
