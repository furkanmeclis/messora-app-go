import type { Metadata } from 'next';
import { Bug } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { MobileErrorList } from './errors-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('mobileApp.errors.title') };
}

const STATUSES = ['open', 'resolved', 'ignored'];
const PLATFORMS = ['ios', 'android'];
const KINDS = ['js_error', 'js_fatal', 'native_crash', 'anr'];

/** The mobile app's error reports, grouped into issues. */
export default async function MobileErrorsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const pick = (v: string | undefined, allowed: string[]) =>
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
        <>
            <Heading
                icon={<Bug />}
                title={t('mobileApp.errors.title')}
                description={t('mobileApp.errors.description')}
            />
            <MobileErrorList rows={rows} filters={filters} />
        </>
    );
}
