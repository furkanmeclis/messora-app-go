'use client';

import { useId, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Globe2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { notify } from '@/components/notify';
import { useLocale, useT } from '@/i18n/client';
import { countryName, countryOptions } from '@/lib/countries';
import type { Schemas } from '@/lib/types';
import { updateTenantAction } from '../../../actions';

/** A region nobody confirmed: derived from the language or backfilled. */
export function needsReview(source: Schemas['CountrySource'] | undefined) {
    return source === 'derived' || source === 'backfill';
}

/**
 * The company's region in the header: change it with a reason (audited in
 * both logs), or confirm a derived or backfilled one as it is.
 */
export function TenantRegion({
    tenant,
}: {
    tenant: Schemas['PlatformTenantDetail'];
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const id = useId();
    const current = tenant.country ?? 'TR';
    const [open, setOpen] = useState(false);
    const [country, setCountry] = useState(current);
    const [reason, setReason] = useState('');
    const [pending, start] = useTransition();
    const countries = useMemo(() => countryOptions(locale), [locale]);

    const send = (next: string, why: string) =>
        start(async () => {
            const r = await updateTenantAction(tenant.id, {
                country: next,
                country_reason: why,
            });
            if (notify(r)) {
                setOpen(false);
                setReason('');
                router.refresh();
            }
        });

    return (
        <span className="inline-flex items-center gap-1.5">
            <Globe2 className="size-3.5" aria-hidden />
            <span data-testid="tenant-region">
                {countryName(current, locale)}
            </span>
            {tenant.country_source && (
                <span className="text-xs">
                    (
                    {t(
                        `platform.tenants.region.source.${tenant.country_source}`,
                    )}
                    )
                </span>
            )}
            <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                    setCountry(current);
                    setOpen(true);
                }}
                data-testid="tenant-region-change"
            >
                {t('platform.tenants.region.change')}
            </Button>
            {needsReview(tenant.country_source) && (
                <Button
                    size="xs"
                    variant="outline"
                    disabled={pending}
                    onClick={() => send(current, 'confirmed')}
                    data-testid="tenant-region-confirm"
                >
                    <Check />
                    {t('platform.tenants.region.confirm')}
                </Button>
            )}
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent data-testid="tenant-region-dialog">
                    <DialogHeader>
                        <DialogTitle>
                            {t('platform.tenants.region.title')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('platform.tenants.region.warning')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor={`${id}-country`}>
                                {t('platform.tenants.region.country')}
                            </Label>
                            <Combobox
                                id={`${id}-country`}
                                options={countries}
                                value={country}
                                onValueChange={setCountry}
                                searchPlaceholder={t(
                                    'common.searchPlaceholder',
                                )}
                                emptyText={t('common.noResults')}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor={`${id}-reason`}>
                                {t('platform.tenants.region.reason')}
                            </Label>
                            <Textarea
                                id={`${id}-reason`}
                                value={reason}
                                maxLength={500}
                                onChange={(e) => setReason(e.target.value)}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setOpen(false)}
                            disabled={pending}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            disabled={pending || reason.trim().length < 3}
                            onClick={() => send(country, reason.trim())}
                            data-testid="tenant-region-save"
                        >
                            {t('platform.tenants.region.save')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </span>
    );
}
