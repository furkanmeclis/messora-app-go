import type { Translate } from '@/i18n/translate';
import type { Contact } from '@/lib/types';
import { contactLabel } from '@/lib/contact-label';

/**
 * How a contact is shown next to its phone: saved name, WhatsApp profile
 * name or "unnamed"; without a phone its @username or "WhatsApp user".
 */
export function contactName(
    t: Translate,
    c: Pick<Contact, 'name' | 'profile_name' | 'phone' | 'wa_username'>,
) {
    return c.phone
        ? c.name || c.profile_name || t('contacts.unnamed')
        : contactLabel(t, c);
}

export const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
