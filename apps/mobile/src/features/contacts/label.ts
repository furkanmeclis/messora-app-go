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

/** The name in the phone's address book, when it differs from the name. */
export function addressBookName(c: {
    name?: string | null;
    address_book_name?: string;
}): string {
    const book = c.address_book_name?.trim() ?? '';
    return book === (c.name ?? '').trim() ? '' : book;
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
