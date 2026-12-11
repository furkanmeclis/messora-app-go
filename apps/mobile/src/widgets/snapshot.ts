// Builds the widgets' props from GET /mobile/widget-summary (WIDGETS.md §3).
// Pure: the summary, the language, the workspace, the privacy settings and
// the time go in; three finished props objects come out. Names and
// previews the person chose to hide never leave this function, so the real
// text never reaches the shared App Group container.
import type { Schemas } from '@/api/client';
import type { Locale } from '@/i18n/config';
import type { MessageKey } from '@/i18n/translate';
import { avatarColor, initials } from '@/ui/avatar';

import {
    countText,
    formatters,
    kindLabel,
    pluralCount,
    widgetCopy,
    type Formatters,
} from './strings';
import type {
    CampaignProps,
    CampaignStage,
    CountTexts,
    Counts,
    GlanceProps,
    InboxProps,
    WidgetBase,
    WidgetCampaign,
    WidgetConversation,
    WidgetImages,
    WidgetState,
} from './types';

export type WidgetSummary = Schemas['MobileWidgetSummary'];

export type SnapshotInput = {
    /** What the app knows: data, no session, or a first fetch that failed. */
    status: 'ok' | 'signedOut' | 'error' | 'placeholder';
    /** The summary (status ok). */
    summary?: WidgetSummary | null;
    locale: Locale;
    /** The active workspace; null when none is signed in. */
    workspace: { name: string; tenantId?: string } | null;
    /** "Show names and messages in widgets" (§8). */
    showContent: boolean;
    /** App lock (Face ID / fingerprint) hides names regardless (§8). */
    appLock: boolean;
    now: number;
    img: WidgetImages;
    /** Tests only: the time zone of dates. */
    timeZone?: string;
};

export type Snapshot = {
    inbox: InboxProps;
    campaign: CampaignProps;
    glance: GlanceProps;
};

/** Neutral avatar of a hidden contact (§5.2). */
export const HIDDEN_AVATAR = '#6C6F7A';

/** A link into the app, always naming the workspace (§6). */
export function widgetUrl(
    path: string,
    tenantId: string | undefined,
    query: Record<string, string> = {},
): string {
    const all = tenantId ? { ...query, workspace: tenantId } : query;
    const q = Object.entries(all)
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('&');
    return `messora://${path}${q ? `?${q}` : ''}`;
}

/** "14:32" today, "Yesterday", "Mon" this week, else "12.11". */
export function conversationTime(f: Formatters, at: Date, now: Date): string {
    const days = f.daysAgo(at, now);
    if (days <= 0) return f.time(at);
    if (days === 1) return f.t('widgets.yesterday');
    if (days < 7) return f.weekday(at);
    return f.dayMonth(at);
}

/** "09:00", "yesterday 18:20", "12.11 18:20" (campaign start / end). */
function campaignMoment(f: Formatters, at: Date, now: Date): string {
    const days = f.daysAgo(at, now);
    if (days <= 0) return f.time(at);
    if (days === 1)
        return `${f.t('widgets.yesterday').toLocaleLowerCase(f.locale)} ${f.time(at)}`;
    return `${f.dayMonth(at)} ${f.time(at)}`;
}

function previewOf(
    f: Formatters,
    c: Schemas['MobileWidgetConversation'],
): string {
    const text = c.preview.replace(/\s+/g, ' ').trim();
    const type = c.last_message_type || 'text';
    if (type === 'text') return text || kindLabel(f.t, 'unknown');
    return text ? `${kindLabel(f.t, type)} · ${text}` : kindLabel(f.t, type);
}

function parseDate(v: string | undefined): Date | null {
    if (!v) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
}

const STAGES = ['sent', 'delivered', 'read', 'replied'] as const;

function campaignOf(
    f: Formatters,
    c: Schemas['MobileWidgetCampaign'],
    tenantId: string | undefined,
    now: Date,
): WidgetCampaign {
    const total = Math.max(0, c.recipients);
    const stages: CampaignStage[] = STAGES.map((key) => {
        const value = Math.max(0, c[key]);
        const ratio = total > 0 ? Math.min(1, value / total) : 0;
        return {
            key,
            label: f.t(`campaigns.stats.${key}` as MessageKey),
            value: f.number(value),
            pct: f.percent(ratio),
            ratio,
        };
    });
    const finished = parseDate(c.finished_at);
    const started = parseDate(c.started_at);
    const when = finished
        ? f.t('widgets.finishedAt', { when: campaignMoment(f, finished, now) })
        : started
          ? f.t('widgets.startedAt', { when: campaignMoment(f, started, now) })
          : '';
    return {
        id: c.id,
        name: c.name,
        status: c.status,
        statusLabel: f.t(`campaigns.status.${c.status}` as MessageKey),
        total,
        stages,
        totalLabel: pluralCount(f, 'widgets.ofRecipients', total),
        when,
        url: widgetUrl(`campaigns/${c.id}`, tenantId),
    };
}

/** Builds the props of all three widgets. */
export function buildSnapshot(input: SnapshotInput): Snapshot {
    const f = formatters(input.locale, input.timeZone);
    const now = new Date(input.now);
    const tenantId = input.workspace?.tenantId;
    const summary = input.status === 'ok' ? (input.summary ?? null) : null;
    const inbox = summary?.inbox ?? null;

    const counts: Counts = {
        unread: inbox?.unread ?? 0,
        unassigned: inbox?.unassigned ?? 0,
        mine: inbox?.assigned_to_me ?? 0,
    };
    const texts: CountTexts =
        inbox && input.status === 'ok'
            ? {
                  unread: countText(f, counts.unread),
                  unassigned: countText(f, counts.unassigned),
                  mine: countText(f, counts.mine),
              }
            : { unread: '–', unassigned: '–', mine: '–' };

    const generated = parseDate(summary?.generated_at) ?? now;
    const at = f.time(generated);
    const signedOut = input.status === 'signedOut' || !input.workspace;
    const hide = !input.showContent || input.appLock;

    // The state of the data shared by every widget.
    const shared: WidgetState = signedOut
        ? 'signedOut'
        : input.status === 'error'
          ? 'error'
          : input.appLock
            ? 'locked'
            : 'ok';
    const base: WidgetBase = {
        v: 1,
        state: shared,
        workspace: signedOut ? '' : (input.workspace?.name ?? ''),
        url: signedOut ? 'messora://' : widgetUrl('inbox', tenantId),
        updated:
            shared === 'ok' || shared === 'locked'
                ? f.t('widgets.updated', { time: at })
                : '',
        updatedStale:
            shared === 'ok' || shared === 'locked'
                ? f.t('widgets.updatedStale', { time: at })
                : '',
        stale: false,
        t: widgetCopy(f, texts),
        img: input.img,
    };
    // A summary without inbox: the member's role cannot read conversations.
    const inboxState: WidgetState =
        (shared === 'ok' || shared === 'locked') &&
        input.status === 'ok' &&
        !inbox
            ? 'noAccess'
            : shared;

    const conversations: WidgetConversation[] =
        inboxState === 'ok' || inboxState === 'locked'
            ? (inbox?.conversations ?? []).slice(0, 3).map((c) => {
                  const when = parseDate(c.last_message_at);
                  const name = c.contact_name.trim() || '–';
                  return {
                      id: c.id,
                      name: hide ? f.t('widgets.hiddenName') : name,
                      initials: hide ? '•' : initials(name) || '•',
                      avatar: hide ? HIDDEN_AVATAR : avatarColor(name),
                      preview: hide
                          ? f.t('widgets.hiddenPreview')
                          : previewOf(f, c),
                      time: when ? conversationTime(f, when, now) : '',
                      unread: c.unread,
                      url: widgetUrl(`inbox/${c.id}`, tenantId),
                  };
              })
            : [];

    const inboxProps: InboxProps = {
        ...base,
        state: inboxState,
        counts,
        countText: texts,
        countUrl: signedOut
            ? { unread: base.url, unassigned: base.url, mine: base.url }
            : {
                  unread: widgetUrl('inbox', tenantId, { unread: '1' }),
                  unassigned: widgetUrl('inbox', tenantId, {
                      assignee: 'unassigned',
                  }),
                  mine: widgetUrl('inbox', tenantId, { assignee: 'me' }),
              },
        showContent: !hide,
        conversations,
    };

    const campaign =
        input.status === 'ok' && summary?.campaign
            ? campaignOf(f, summary.campaign, tenantId, now)
            : null;
    const campaignProps: CampaignProps = {
        ...base,
        // App lock does not hide campaign names (not personal data, §7).
        state: shared === 'locked' ? 'ok' : shared,
        url: signedOut
            ? base.url
            : (campaign?.url ?? widgetUrl('campaigns', tenantId)),
        ...(campaign ? { campaign } : {}),
    };

    const glanceProps: GlanceProps = {
        ...base,
        // Counts only: never names, so app lock changes nothing (§4.7).
        state: inboxState === 'locked' ? 'ok' : inboxState,
        counts,
        countText: texts,
        inline:
            inboxState === 'ok' || inboxState === 'locked'
                ? f.t('widgets.inline', {
                      unread: texts.unread,
                      unassigned: texts.unassigned,
                  })
                : f.t('widgets.messora'),
    };

    return { inbox: inboxProps, campaign: campaignProps, glance: glanceProps };
}

/** The iOS stale entry: the same props with the stale note (§9). */
export function staleOf<T extends WidgetBase>(props: T): T {
    return { ...props, stale: true };
}
