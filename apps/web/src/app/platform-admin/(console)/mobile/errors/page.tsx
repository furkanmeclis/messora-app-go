import type { Metadata } from 'next';
import { Bug } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { FilterSelect, SearchBox } from '../../admin-table';
import { AdminListPage } from '../../list-page';
import { MobileErrorList } from './errors-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('mobileApp.errors.title') };
}

const STATUSES = ['open', 'resolved', 'ignored'] as const;
const PLATFORMS = ['ios', 'android'] as const;
const KINDS = ['js_error', 'js_fatal', 'native_crash', 'anr'] as const;

/** The mobile app's error reports, grouped into issues. */
export default async function MobileErrorsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const pick = (v: string | undefined, allowed: readonly string[]) =>
        allowed.includes(v ?? '') ? v! : '';
    const filters = {
        status: pick(sp.status, STATUSES),
        platform: pick(sp.platform, PLATFORMS),
        kind: pick(sp.kind, KINDS),
        version: (sp.version ?? '').trim().slice(0, 40),
        q: (sp.q ?? '').trim().slice(0, 200),
    };
    const p = new URLSearchParams({ limit: '200' });
    for (const [k, v] of Object.entries(filters)) if (v) p.set(k, v);
    const [t, , rows] = await Promise.all([
        getT(),
        requirePlatformMe(),
        papi<Schemas['MobileErrorIssue'][]>(
            `/platform/mobile-app/errors?${p}`,
        ).then((r) => r.data),
    ]);
    return (
        <AdminListPage
            icon={<Bug />}
            title={t('mobileApp.errors.title')}
            description={t('mobileApp.errors.description')}
            filters={{
                search: { placeholder: t('mobileApp.errors.search') },
                chips: {
                    allLabel: t('ops.errors.allStatuses'),
                    chips: STATUSES.map((s) => ({
                        value: s,
                        label: t(`ops.errors.status.${s}`),
                        tone:
                            s === 'open'
                                ? 'bad'
                                : s === 'resolved'
                                  ? 'good'
                                  : 'muted',
                    })),
                },
                selects: (
                    <>
                        <SearchBox
                            param="version"
                            placeholder={t('mobileApp.errors.version')}
                            className="min-w-32 flex-none sm:w-32"
                        />
                        <FilterSelect
                            param="platform"
                            label={t('mobileApp.errors.allPlatforms')}
                            options={PLATFORMS.map((p) => ({
                                value: p,
                                label: t(`mobileApp.platform.${p}`),
                            }))}
                        />
                        <FilterSelect
                            param="kind"
                            label={t('mobileApp.errors.allKinds')}
                            options={KINDS.map((k) => ({
                                value: k,
                                label: t(`mobileApp.errors.kinds.${k}`),
                            }))}
                        />
                    </>
                ),
                selectParams: ['version', 'platform', 'kind'],
            }}
        >
            <MobileErrorList rows={rows} />
        </AdminListPage>
    );
}
