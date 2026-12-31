import type { Metadata } from 'next';
import { MessageSquareHeart } from 'lucide-react';
import { getT } from '@/i18n/server';
import { localeNames, locales } from '@/i18n/config';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { FilterSelect } from '../../admin-table';
import { AdminListPage } from '../../list-page';
import { MODULE_KEYS, moduleName } from '@/lib/feedback-modules';
import { AnswersTable, FeedbackStats } from './answers-client';

const STATUSES = ['new', 'reviewed'] as const;
const KINDS = ['module', 'periodic', 'general', 'opt_out'] as const;
/** Scores as they are told apart at a glance. */
const SCORES = { '1-5': [1, 5], '6-8': [6, 8], '9-10': [9, 10] } as const;

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('feedback.admin.tabs.answers') };
}

type Params = Partial<
    Record<
        | 'status'
        | 'kind'
        | 'module'
        | 'score'
        | 'locale'
        | 'tenant_id'
        | 'from'
        | 'to',
        string
    >
>;

/** The answers of the feedback forms, their averages and their course. */
export default async function FeedbackAnswersPage({
    searchParams,
}: {
    searchParams: Promise<Params>;
}) {
    const sp = await searchParams;
    const q = new URLSearchParams();
    const oneOf = (k: keyof Params, all: readonly string[]) => {
        if (sp[k] && all.includes(sp[k])) q.set(k, sp[k]);
    };
    oneOf('kind', KINDS);
    oneOf('module', MODULE_KEYS);
    oneOf('locale', locales);
    if (sp.score && sp.score in SCORES) {
        const [min, max] = SCORES[sp.score as keyof typeof SCORES];
        q.set('score_min', String(min));
        q.set('score_max', String(max));
    }
    if (sp.tenant_id && /^[0-9a-f-]{36}$/i.test(sp.tenant_id))
        q.set('tenant_id', sp.tenant_id);
    for (const k of ['from', 'to'] as const)
        if (sp[k] && /^\d{4}-\d{2}-\d{2}$/.test(sp[k])) q.set(k, sp[k]);
    const list = new URLSearchParams(q);
    if (sp.status && (STATUSES as readonly string[]).includes(sp.status))
        list.set('status', sp.status);
    const [t, items, stats] = await Promise.all([
        getT(),
        papi<Schemas['PlatformFeedbackResponse'][]>(
            `/platform/feedback/responses?${list}`,
        ).then((r) => r.data),
        papi<Schemas['PlatformFeedbackStats']>(
            `/platform/feedback/stats?${q}`,
        ).then((r) => r.data),
    ]);
    const companies = [
        ...new Map(items.map((i) => [i.tenant.id, i.tenant.name])),
    ].sort((a, b) => a[1].localeCompare(b[1]));
    return (
        <AdminListPage
            icon={<MessageSquareHeart />}
            title={t('support.admin.feedback.title')}
            description={t('feedback.admin.answers.description')}
            intro={<FeedbackStats stats={stats} />}
            filters={{
                chips: {
                    allLabel: t('support.admin.feedback.all'),
                    chips: STATUSES.map((s) => ({
                        value: s,
                        label: t(`support.admin.feedback.status.${s}`),
                        tone: s === 'new' ? 'warn' : 'muted',
                    })),
                },
                selects: (
                    <>
                        <FilterSelect
                            param="kind"
                            label={t('feedback.admin.answers.anyKind')}
                            options={KINDS.map((k) => ({
                                value: k,
                                label: t(`feedback.admin.answers.kind.${k}`),
                            }))}
                        />
                        <FilterSelect
                            param="module"
                            label={t('feedback.admin.answers.anyModule')}
                            options={MODULE_KEYS.map((k) => ({
                                value: k,
                                label: moduleName(t, k),
                            }))}
                        />
                        <FilterSelect
                            param="score"
                            label={t('feedback.admin.answers.anyScore')}
                            options={Object.keys(SCORES).map((k) => ({
                                value: k,
                                label: k.replace('-', '–'),
                            }))}
                        />
                        <FilterSelect
                            param="locale"
                            label={t('feedback.admin.answers.anyLanguage')}
                            options={locales.map((l) => ({
                                value: l,
                                label: localeNames[l],
                            }))}
                        />
                        {companies.length > 0 && (
                            <FilterSelect
                                param="tenant_id"
                                label={t(
                                    'support.admin.feedback.columns.company',
                                )}
                                options={companies.map(([value, label]) => ({
                                    value,
                                    label,
                                }))}
                            />
                        )}
                    </>
                ),
                selectParams: [
                    'kind',
                    'module',
                    'score',
                    'locale',
                    'tenant_id',
                ],
                dateRange: true,
            }}
        >
            <AnswersTable items={items} />
        </AdminListPage>
    );
}
