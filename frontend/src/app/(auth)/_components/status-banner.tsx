import { TriangleAlert, Wrench } from 'lucide-react';
import { getT } from '@/i18n/server';
import { publicStatus, statusPageURL } from '@/lib/server/status';
import { FormAlert } from './fields';

/**
 * A short notice on the sign-in page while Messora's services are not all
 * operational (the public status, GET /api/v1/status). Nothing when the
 * status cannot be read in time: it never holds the page up.
 */
export async function StatusBanner() {
    const [status, url] = await Promise.all([publicStatus(), statusPageURL()]);
    if (!status || status.status === 'operational') return null;
    const t = await getT();
    const maintenance = status.status === 'maintenance';
    const Icon = maintenance ? Wrench : TriangleAlert;
    return (
        <div data-testid="status-banner" data-status={status.status}>
            <FormAlert tone="info">
                <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                    {maintenance
                        ? t('ops.banner.maintenance')
                        : t('ops.banner.problem')}{' '}
                    {url && (
                        <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium underline underline-offset-4"
                        >
                            {t('ops.banner.details')}
                        </a>
                    )}
                </span>
            </FormAlert>
        </div>
    );
}
