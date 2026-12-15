import { contactLabel } from '@/features/contacts/label';
import type { Translate } from '@/i18n/translate';
import { groupMetaEvents, metaEvent, metaProblem } from '@/i18n/meta-texts.gen';
import type { ModuleKey } from '@/navigation/modules';

import type { OpsOverview } from './model';

export type AttentionItem = {
    key: string;
    kind: 'people' | 'account' | 'quality' | 'template' | 'jobs' | 'ai' | 'run';
    tone: 'danger' | 'warning';
    title: string;
    note?: string;
    /** The module that shows it. */
    to?: ModuleKey;
};

export type NewsItem = {
    key: string;
    tone: 'info' | 'success';
    title: string;
    note: string;
};

/**
 * Everything the overview reports, as sentences: what someone has to act on
 * (serious first) and, apart from it, news from Meta such as an approved
 * template or a raised limit. The same event twice is one entry with a count.
 */
export function attentionOf(
    t: Translate,
    locale: string,
    data: OpsOverview,
    when: (iso: string) => string,
): { items: AttentionItem[]; news: NewsItem[] } {
    const items: AttentionItem[] = [];
    const news: NewsItem[] = [];
    const waiting = data.conversations?.awaiting_human_total ?? 0;
    if (waiting > 0)
        items.push({
            key: 'awaiting',
            kind: 'people',
            tone: 'danger',
            title: t('dashboard.attention.awaiting', { count: waiting }),
            to: 'inbox',
        });
    const a = data.alerts;
    if (a) {
        for (const x of a.accounts) {
            const raw = x.status !== 'active' ? x.last_error : x.token_warning;
            const p =
                raw && x.status !== 'disconnected'
                    ? metaProblem(locale, raw)
                    : undefined;
            items.push({
                key: `account-${x.account_id}`,
                kind: 'account',
                tone: p
                    ? p.tone === 'danger'
                        ? 'danger'
                        : 'warning'
                    : x.status === 'disconnected'
                      ? 'danger'
                      : 'warning',
                title:
                    p?.title ??
                    (x.status !== 'active'
                        ? t(`dashboard.alerts.accountStatus.${x.status}`)
                        : x.token_expires_at
                          ? t('dashboard.alerts.tokenExpires', {
                                date: when(x.token_expires_at),
                            })
                          : t('dashboard.alerts.accountCheck')),
                note: [x.name, p?.code].filter(Boolean).join(' · '),
                to: 'channels',
            });
        }
        const low = new Set<string>();
        for (const n of a.numbers) {
            const q = metaEvent(locale, {
                kind: 'quality_rating_change',
                quality: n.quality_rating,
            });
            low.add(n.display_phone_number);
            items.push({
                key: `number-${n.phone_number_id}`,
                kind: 'quality',
                tone: n.quality_rating === 'RED' ? 'danger' : 'warning',
                title: q.title,
                note: n.display_phone_number || n.verified_name,
                to: 'channels',
            });
        }
        for (const g of groupMetaEvents(locale, a.events)) {
            const { tone, title, code, kind } = g.text;
            const note = [
                code,
                g.source,
                g.count > 1 && t('dashboard.times', { count: g.count }),
                when(g.at),
            ]
                .filter(Boolean)
                .join(' · ');
            if (tone === 'info' || tone === 'success') {
                news.push({ key: g.key, tone, title, note });
                continue;
            }
            // The number's own row above already says it.
            if (kind.startsWith('quality_') && low.has(g.source)) continue;
            const template = kind.startsWith('template_');
            items.push({
                key: g.key,
                kind: template ? 'template' : 'account',
                tone,
                title,
                note,
                to: template ? 'templates' : 'channels',
            });
        }
        if (a.ai_budget?.exceeded)
            items.push({
                key: 'budget',
                kind: 'ai',
                tone: 'warning',
                title: t('dashboard.alerts.budget'),
            });
        if (a.failed_jobs > 0)
            items.push({
                key: 'jobs',
                kind: 'jobs',
                tone: 'warning',
                title: t('dashboard.alerts.failedJobs', {
                    count: a.failed_jobs,
                }),
                note: t('dashboard.alerts.failedJobsWhere'),
            });
    }
    const failed = data.automations?.failed_total ?? 0;
    if (failed > 0)
        items.push({
            key: 'runs',
            kind: 'run',
            tone: 'warning',
            title: t('dashboard.attention.failedRuns', { count: failed }),
            to: 'automations',
        });
    return {
        items: [
            ...items.filter((x) => x.tone === 'danger'),
            ...items.filter((x) => x.tone === 'warning'),
        ],
        news,
    };
}

export type WaitingCustomer = {
    id: string;
    name: string;
    since: string;
    unread: number;
    why: 'person' | 'unassigned' | 'reply';
    reason?: string;
    assignee?: string;
};

/**
 * The three waiting lists as one, each conversation once (the most urgent
 * reason wins), the longest wait first within a reason.
 */
export function waitingCustomers(
    t: Translate,
    data: OpsOverview,
): WaitingCustomer[] {
    const c = data.conversations;
    if (!c) return [];
    const nameOf = (x: {
        contact_name: string;
        phone_e164: string;
        wa_username?: string;
    }) =>
        contactLabel(t, {
            name: x.contact_name,
            phone: x.phone_e164,
            wa_username: x.wa_username,
        });
    const all: WaitingCustomer[] = [
        ...c.awaiting_human.map((x) => ({
            id: x.conversation_id,
            name: nameOf(x),
            since: x.escalated_at,
            unread: 0,
            why: 'person' as const,
            reason: x.reason,
        })),
        ...c.unassigned.map((x) => ({
            id: x.conversation_id,
            name: nameOf(x),
            since: x.waiting_since,
            unread: x.unread_count,
            why: 'unassigned' as const,
        })),
        ...c.waiting_reply.map((x) => ({
            id: x.conversation_id,
            name: nameOf(x),
            since: x.waiting_since,
            unread: x.unread_count,
            why: 'reply' as const,
            assignee: x.assignee_name ?? undefined,
        })),
    ];
    const rank = { person: 0, unassigned: 1, reply: 2 };
    const seen = new Set<string>();
    return all
        .filter((x) => !seen.has(x.id) && Boolean(seen.add(x.id)))
        .sort(
            (a, b) =>
                rank[a.why] - rank[b.why] ||
                Date.parse(a.since) - Date.parse(b.since),
        );
}
