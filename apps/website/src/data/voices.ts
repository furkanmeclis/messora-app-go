// What customers let us say about them: comments and the list "Our customers"
// (docs/SUPPORT.md "On the website").
//
// Only texts from the admin panel's list "Ready to publish" (Feedback → For the
// website) belong here, word for word: a shorter version needs a new permission.
// Never an example, a made-up comment or a screenshot. After the deploy mark the
// text as published there; when it turns up under "Remove from the website", take
// it out here first and then mark it as removed.
//
// While both lists are empty nothing of this is built: no section, no page, no link.
import type { FeatureKey, Lang } from './types.ts';

export interface Quote {
  /** The id in the admin panel's list, to find it again. */
  id: string;
  /** The feature page it stands on; null: about Messora as a whole. */
  feature: FeatureKey | null;
  /** Exactly as approved, in the language it was written in. */
  text: string;
  lang: Lang;
  /** The approved signature ("Name · Company" or "Company"); '' is anonymous. */
  signedAs: string;
}

export interface Customer {
  id: string;
  /** The company's name as approved. */
  name: string;
  /** A file under public/customers/, only with the permission for the logo. */
  logo?: string;
  /** What Messora made easier, when they wrote something. */
  text?: string;
  lang?: Lang;
}

export const quotes: Quote[] = [];
export const customers: Customer[] = [];

/** The comments of a feature page. */
export const quotesOf = (feature: FeatureKey, all: Quote[] = quotes): Quote[] => all.filter((q) => q.feature === feature);

/** Whether the page with every comment and customer exists. */
export const hasReviews = (q: Quote[] = quotes, c: Customer[] = customers): boolean => q.length + c.length > 0;

/** The page's path in every language, without the first slash; none while there is nothing to show. */
export const reviewPages = (langs: readonly Lang[], q: Quote[] = quotes, c: Customer[] = customers): { lang: Lang; path: string }[] =>
  hasReviews(q, c) ? langs.map((lang) => ({ lang, path: `${lang === 'tr' ? '' : `${lang}/`}customer-reviews` })) : [];
