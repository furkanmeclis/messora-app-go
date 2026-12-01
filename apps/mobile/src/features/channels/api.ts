import { useQuery } from '@tanstack/react-query';

import { unwrap, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';

export type PhoneNumber = Schemas['PhoneNumber'];
export type WhatsAppAccount = Schemas['WhatsAppAccount'];

export const channelKeys = {
    numbers: (ws: string) => wsKey(ws, 'channels', 'numbers'),
    accounts: (ws: string) => wsKey(ws, 'channels', 'accounts'),
};

export function usePhoneNumbers() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: channelKeys.numbers(ws.id),
        queryFn: async () =>
            (await unwrap(api.GET('/channels/phone-numbers'))).data,
    });
}

export function useWhatsAppAccounts() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: channelKeys.accounts(ws.id),
        queryFn: async () => (await unwrap(api.GET('/channels/accounts'))).data,
    });
}

export type Quality = 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';

/** Meta's quality rating, normalised (NA and blanks are unknown). */
export function qualityOf(raw: string): Quality {
    const q = raw.toUpperCase();
    return q === 'GREEN' || q === 'YELLOW' || q === 'RED' ? q : 'UNKNOWN';
}

/** How a status reads: a colour family for its dot or pill. */
export type Tone = 'neutral' | 'success' | 'warning' | 'danger';

export function qualityTone(q: Quality): Tone {
    return q === 'GREEN'
        ? 'success'
        : q === 'YELLOW'
          ? 'warning'
          : q === 'RED'
            ? 'danger'
            : 'neutral';
}

/** "TIER_10K" → "10K", "TIER_UNLIMITED" → null (unlimited), "" → "" (unknown). */
export function tierOf(raw: string): string | null {
    if (!raw) return '';
    const v = raw.replace(/^TIER_/, '');
    return v === 'UNLIMITED' ? null : v;
}

/** Numbers grouped under their account (accounts in API order). */
export function groupNumbers(
    accounts: WhatsAppAccount[],
    numbers: PhoneNumber[],
): { account: WhatsAppAccount | null; numbers: PhoneNumber[] }[] {
    const out = accounts.map((a) => ({
        account: a as WhatsAppAccount | null,
        numbers: numbers.filter((n) => n.account_id === a.id),
    }));
    const orphan = numbers.filter(
        (n) => !accounts.some((a) => a.id === n.account_id),
    );
    if (orphan.length) out.push({ account: null, numbers: orphan });
    return out;
}
