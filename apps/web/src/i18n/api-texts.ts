import type { Locale } from './config';
import de from './messages/de/api-texts.ts';
import es from './messages/es/api-texts.ts';
import fr from './messages/fr/api-texts.ts';
import it from './messages/it/api-texts.ts';

/**
 * The API's English texts in the languages after Turkish: validation
 * messages and stored problems by their text (Go format strings, see
 * by-text.ts), audit actions by code and request-schema reasons by pattern.
 * Turkish keeps its own files (messages/tr/validation.ts, stored-errors.ts,
 * audit-actions.ts, schema-messages.ts).
 */
export type ApiTexts = {
    validation: Record<string, string>;
    stored: Record<string, string>;
    audit: Record<string, string>;
    schema: Record<string, string>;
};

export const apiTexts: Partial<Record<Locale, ApiTexts>> = { de, fr, it, es };
