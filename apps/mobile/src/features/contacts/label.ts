import type { Translate } from '@/i18n/translate';

/**
 * How a WhatsApp person is shown. Someone who hides their number has no
 * phone (an empty string): their @username stands in its place, and
 * "WhatsApp user" when WhatsApp gave neither. Servers before phone-less
 * contacts send no wa_username.
 */
type Person = {
    name?: string | null;
    profile_name?: string | null;
    phone?: string | null;
    wa_username?: string | null;
};

/** The phone number, or the @username of someone without one ("" = neither). */
export function contactAddress(
    c: Pick<Person, 'phone' | 'wa_username'>,
): string {
    return c.phone || (c.wa_username ? `@${c.wa_username}` : '');
}

/** Saved name, WhatsApp profile name, phone, @username or "WhatsApp user". */
export function contactLabel(t: Translate, c: Person): string {
    return (
        c.name?.trim() ||
        c.profile_name?.trim() ||
        contactAddress(c) ||
        t('contacts.whatsappUser')
    );
}

/** What finds the contact's conversations in a search. */
export function contactQuery(c: Person): string {
    return (contactAddress(c) || c.name || c.profile_name || '').slice(0, 100);
}
