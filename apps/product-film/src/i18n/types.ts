/** Languages of the website and the panel. */
export const LANGS = ["tr", "en", "de", "fr", "it", "es"] as const;
export type Lang = (typeof LANGS)[number];

/** A headline in two sentences; the second one arrives later. */
type Pair = readonly [string, string];

type Six<T> = readonly [T, T, T, T, T, T];
type Twelve<T> = readonly [...Six<T>, ...Six<T>];

/** Every word, name and number format of the film. A missing key fails `npm run typecheck`. */
export interface Dictionary {
  /** Locale of number, currency and time formats. */
  readonly intl: string;
  readonly currency: "USD" | "GBP" | "EUR";
  /** The estimated fee of the sample campaign (the website's illustration, not a quote). */
  readonly fee: number;

  readonly headlines: {
    readonly arrival: string;
    readonly inbox: Pair;
    readonly ai: Pair;
    readonly campaign: string;
    readonly closing: string;
  };

  readonly people: {
    /** The six conversations of the list; the first one is followed through the film. */
    readonly customers: Six<string>;
    /** Initials of the people who only fly by; # is a number without a name. */
    readonly crowd: Twelve<string>;
    /** Masked number of the first customer. */
    readonly phone: string;
    readonly agent: string;
    readonly colleague: string;
  };

  readonly messages: {
    /** What the other five customers of the list wrote. */
    readonly list: readonly [string, string, string, string, string];
    /** Messages that only fly by in the opening. */
    readonly crowd: Twelve<string>;
  };

  readonly conversation: {
    readonly question: string;
    readonly aiAnswer: string;
    readonly followUp: string;
    readonly need: string;
    readonly agentReply: string;
  };

  /** Interface texts, worded as in the panel. */
  readonly ui: {
    readonly inbox: string;
    readonly search: string;
    readonly filters: string;
    readonly unassigned: string;
    /** {name} */
    readonly assignedTo: string;
    readonly ai: string;
    readonly person: string;
    readonly today: string;
    readonly thinking: string;
    readonly handedOver: string;
    readonly unsure: string;
    /** {name} is what the customer needs. */
    readonly need: string;
    readonly takeOver: string;
    readonly reply: string;
    readonly campaign: string;
    readonly recipientsTitle: string;
    readonly audience: string;
    readonly optedOut: string;
    readonly willReceive: string;
    readonly fee: string;
    readonly start: string;
  };
}
