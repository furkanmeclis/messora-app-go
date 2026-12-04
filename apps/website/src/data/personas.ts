// The people, places and numbers shown in the site's product illustrations
// (HeroVisual, Mock, the header's menu), one set per language, so a page never
// shows a name, city, phone number or currency of another market. All of it is
// invented: e-mail addresses use the reserved example domains and phone
// numbers are masked, so nothing can belong to a real person. Amounts are
// illustrations, not Meta's rates.
import type { Lang } from './types';
import { LANG_INFO } from '../i18n/tx';

export interface Persona {
  /** The customer in the open conversation. */
  first: string;
  last: string;
  city: string;
  /** The city as a contact tag (lower case, as the panel stores it). */
  tag: string;
  email: string;
  /** Other customers of the list; `brief` is shortened to a last initial. */
  others: { done: string; brief: string; waiting: string };
  /** The team member who takes over, and a colleague. */
  agent: string;
  agentInitial: string;
  colleague: string;
  /** Masked numbers: an unknown customer and the company's own line. */
  phone: string;
  line: string;
  /** Country code followed by X, for API examples. */
  apiPhone: string;
  /** What the language calls artificial intelligence, short. */
  ai: string;
  coupon: string;
  orderRef: string;
  template: string;
  /** Two-letter country of the sample audience, and its estimated fee. */
  country: string;
  currency: 'EUR' | 'GBP' | 'USD';
  fee: number;
}

const people: Record<Lang, Persona> = {
  tr: {
    first: 'Ayşe', last: 'Yılmaz', city: 'İzmir', tag: 'izmir', email: 'ayse@example.com',
    others: { done: 'Mert Kaya', brief: 'Deniz Ö.', waiting: 'Can Bilgin' },
    agent: 'Elif', agentInitial: 'K.', colleague: 'Mert',
    phone: '+90 5** *** 107', line: '+90 850 *** ** **', apiPhone: '+905XXXXXXXXX', ai: 'AI',
    coupon: 'KASIM15', orderRef: 'siparis-48213', template: 'kargo_yolda', country: 'TR', currency: 'USD', fee: 12.15,
  },
  en: {
    first: 'Olivia', last: 'Bennett', city: 'Leeds', tag: 'leeds', email: 'olivia@example.com',
    others: { done: 'James Walker', brief: 'Mia R.', waiting: 'Daniel Hughes' },
    agent: 'Emma', agentInitial: 'C.', colleague: 'Jack',
    phone: '+44 7** *** 107', line: '+44 20 **** ****', apiPhone: '+447XXXXXXXXX', ai: 'AI',
    coupon: 'NOV15', orderRef: 'order-48213', template: 'order_shipped', country: 'GB', currency: 'GBP', fee: 42.59,
  },
  de: {
    first: 'Lena', last: 'Hoffmann', city: 'Hamburg', tag: 'hamburg', email: 'lena@example.com',
    others: { done: 'Jonas Weber', brief: 'Mia S.', waiting: 'Tim Becker' },
    agent: 'Julia', agentInitial: 'K.', colleague: 'Max',
    phone: '+49 1** *** 107', line: '+49 40 ******', apiPhone: '+4915XXXXXXXXX', ai: 'KI',
    coupon: 'HERBST15', orderRef: 'bestellung-48213', template: 'bestellung_versendet', country: 'DE', currency: 'EUR', fee: 126.11,
  },
  fr: {
    first: 'Camille', last: 'Laurent', city: 'Lyon', tag: 'lyon', email: 'camille@example.com',
    others: { done: 'Hugo Martin', brief: 'Inès D.', waiting: 'Louis Petit' },
    agent: 'Claire', agentInitial: 'M.', colleague: 'Thomas',
    phone: '+33 6** *** 107', line: '+33 4 ** ** ** **', apiPhone: '+336XXXXXXXX', ai: 'IA',
    coupon: 'NOV15', orderRef: 'commande-48213', template: 'commande_expediee', country: 'FR', currency: 'EUR', fee: 79.39,
  },
  it: {
    first: 'Giulia', last: 'Conti', city: 'Bologna', tag: 'bologna', email: 'giulia@example.com',
    others: { done: 'Marco Ricci', brief: 'Sara B.', waiting: 'Luca Greco' },
    agent: 'Elena', agentInitial: 'F.', colleague: 'Paolo',
    phone: '+39 3** *** 107', line: '+39 051 *** ***', apiPhone: '+393XXXXXXXXX', ai: 'AI',
    coupon: 'NOV15', orderRef: 'ordine-48213', template: 'ordine_spedito', country: 'IT', currency: 'EUR', fee: 63.78,
  },
  es: {
    first: 'Lucía', last: 'Navarro', city: 'Valencia', tag: 'valencia', email: 'lucia@example.com',
    others: { done: 'Javier Molina', brief: 'Marta S.', waiting: 'Pablo Ortiz' },
    agent: 'Elena', agentInitial: 'R.', colleague: 'Diego',
    phone: '+34 6** *** 107', line: '+34 96* *** ***', apiPhone: '+346XXXXXXXX', ai: 'IA',
    coupon: 'NOV15', orderRef: 'pedido-48213', template: 'pedido_enviado', country: 'ES', currency: 'EUR', fee: 56.75,
  },
};

const initials = (name: string) => name.split(' ').map((w) => w[0]).join('');

/** The persona of a language with the derived names and formatted values the illustrations show. */
export function persona(lang: Lang) {
  const p = people[lang];
  const intl = LANG_INFO[lang].intl;
  const num = (n: number) => new Intl.NumberFormat(intl, { useGrouping: 'always' }).format(n);
  return {
    ...p,
    name: `${p.first} ${p.last}`,
    agentName: `${p.agent} ${p.agentInitial}`,
    initials,
    num,
    money: new Intl.NumberFormat(intl, { style: 'currency', currency: p.currency, currencyDisplay: 'narrowSymbol' }).format(p.fee),
    consentDate: new Intl.DateTimeFormat(intl, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(2026, 9, 12)),
    audience: { all: num(1200), out: num(85), sent: num(1115) },
  };
}
