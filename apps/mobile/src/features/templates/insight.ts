import type { MessageKey, Translate } from '@/i18n/translate';

import type { Template, TimelineEntry } from './api';
import { rejectionOf } from './draft';
import { categoryLabel, rejectionText, statusLabel } from './labels';

/** What Meta reports about a template in plain words, free of React. */

type When = (iso: string) => string;

const PAUSES = ['FIRST_PAUSE', 'SECOND_PAUSE'];
export const QUALITIES = ['GREEN', 'YELLOW', 'RED', 'UNKNOWN'];

/** "ORDER_STATUS" as "Order status": codes without a text of their own. */
export function codeWords(code: string): string {
    const s = code.trim().replace(/_+/g, ' ').toLowerCase();
    return s.charAt(0).toUpperCase() + s.slice(1);
}

/** What a status means for sending. */
function statusMeaning(t: Translate, status: string, reason?: string): string {
    switch (status) {
        case 'PENDING':
            return t('templates.picker.pending');
        case 'PAUSED':
            return t(
                reason && PAUSES.includes(reason)
                    ? (`templates.status.${reason}` as MessageKey)
                    : 'templates.status.paused',
            );
        case 'DISABLED':
            return t('templates.status.disabled');
        default:
            return t('templates.picker.notApproved');
    }
}

/**
 * Why a template cannot be sent and what Meta says about it, a sentence a
 * line. Approved templates have lines only when Meta will disable them.
 */
export function statusLines(t: Translate, x: Template, when: When): string[] {
    const status = x.status.toUpperCase();
    const rejected = rejectionOf(x);
    const out: string[] = [];
    if (status !== 'APPROVED')
        out.push(
            rejected
                ? rejectionText(t, rejected)
                : statusMeaning(t, status, x.status_title?.toUpperCase()),
        );
    const says =
        status === 'REJECTED'
            ? x.rejection_detail
            : status === 'APPROVED'
              ? undefined
              : x.status_detail;
    if (says?.trim())
        out.push(t('templates.status.metaSays', { text: says.trim() }));
    if (status === 'REJECTED' && x.rejection_recommendation?.trim())
        out.push(
            t('templates.status.recommends', {
                text: x.rejection_recommendation.trim(),
            }),
        );
    if (x.disable_at && status !== 'DISABLED')
        out.push(t('templates.status.disableAt', { time: when(x.disable_at) }));
    return out;
}

/** The change of category Meta announced or made, and what it costs. */
export function categoryNews(
    t: Translate,
    x: Template,
    day: When,
): { title: string; body: string; announced: boolean } | null {
    const now = categoryLabel(t, x.category);
    const body = t('templates.categoryChange.price');
    if (x.announced_category && x.announced_category !== x.category) {
        const v = { from: now, to: categoryLabel(t, x.announced_category) };
        return {
            announced: true,
            body,
            title: x.announced_category_at
                ? t('templates.categoryChange.willAt', {
                      ...v,
                      date: day(x.announced_category_at),
                  })
                : t('templates.categoryChange.will', v),
        };
    }
    if (x.previous_category && x.previous_category !== x.category)
        return {
            announced: false,
            body,
            title: t('templates.categoryChange.changed', {
                from: categoryLabel(t, x.previous_category),
                to: now,
            }),
        };
    return null;
}

export function qualityLabel(t: Translate, q: string): string {
    const k = q.toUpperCase();
    return QUALITIES.includes(k)
        ? t(`templates.quality.${k}` as MessageKey)
        : codeWords(q);
}

const PARTS = ['header', 'body', 'footer', 'buttons', 'category', 'other'];

/** One line of the history; null for a kind this version does not know. */
export function timelineText(
    t: Translate,
    e: TimelineEntry,
    day: When,
): { title: string; note?: string } | null {
    switch (e.type) {
        case 'submitted':
            return { title: t('templates.timeline.submitted') };
        case 'status': {
            const to = (e.to ?? '').toUpperCase();
            const reason = e.reason?.toUpperCase();
            return {
                title: t('templates.timeline.status', {
                    to: statusLabel(t, to),
                }),
                note:
                    !reason || reason === 'NONE'
                        ? undefined
                        : to === 'REJECTED'
                          ? rejectionText(t, reason)
                          : to === 'PAUSED' || to === 'DISABLED'
                            ? statusMeaning(t, to, reason)
                            : undefined,
            };
        }
        case 'quality':
            return { title: qualityLabel(t, e.to ?? 'UNKNOWN') };
        case 'category':
        case 'category_announced': {
            const v = {
                from: categoryLabel(t, e.from ?? ''),
                to: categoryLabel(t, e.to ?? ''),
            };
            return {
                title:
                    e.type === 'category'
                        ? t('templates.categoryChange.changed', v)
                        : e.effective_at
                          ? t('templates.categoryChange.willAt', {
                                ...v,
                                date: day(e.effective_at),
                            })
                          : t('templates.categoryChange.will', v),
            };
        }
        case 'edited': {
            const parts = (e.changed ?? []).filter((p) => PARTS.includes(p));
            return {
                title: parts.length
                    ? t('templates.timeline.editedParts', {
                          parts: parts
                              .map((p) =>
                                  t(
                                      `templates.timeline.parts.${p}` as MessageKey,
                                  ),
                              )
                              .join(', '),
                      })
                    : t('templates.timeline.edited'),
            };
        }
        default:
            return null;
    }
}
