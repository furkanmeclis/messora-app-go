'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Globe2, Lock } from 'lucide-react';
import { Combobox } from '@/components/ui/combobox';
import { notify } from '@/components/notify';
import { useLocale, useT } from '@/i18n/client';
import { taxLabel } from '@/lib/billing';
import { countryName, countryOptions } from '@/lib/countries';
import type { Schemas } from '@/lib/types';
import { updateWorkspaceRegionAction } from './actions';
import { Row, Section } from './section';

/**
 * The company's region: decides the currency and tax of billing. The owner
 * changes it until the first proforma or invoice; then only support can.
 */
export function CompanyRegion({
    region,
    canEdit,
}: {
    region: Schemas['WorkspaceRegion'];
    canEdit: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const [country, setCountry] = useState(region.country);
    const [saving, start] = useTransition();
    const countries = useMemo(() => countryOptions(locale), [locale]);
    const editable = canEdit && !region.locked;

    const save = () =>
        start(async () => {
            const r = await updateWorkspaceRegionAction(country);
            if (notify(r)) router.refresh();
            else setCountry(region.country);
        });

    const billing =
        region.billing.currency === 'TRY'
            ? t('settings.region.billingTry', {
                  tax: taxLabel(
                      region.billing.tax_included_name ?? 'KDV',
                      locale,
                  ),
              })
            : t('settings.region.billingUsd');

    return (
        <Section
            id="region"
            title={
                <span className="flex items-center gap-2">
                    <Globe2 className="size-4 text-primary" />
                    {t('settings.region.title')}
                </span>
            }
            description={t('settings.region.description')}
            dirty={country !== region.country}
            saving={saving}
            onSave={save}
            onReset={() => setCountry(region.country)}
            readOnly={!editable}
        >
            <Row
                label={t('settings.region.country')}
                htmlFor="company-region"
                hint={billing}
            >
                {editable ? (
                    <Combobox
                        id="company-region"
                        options={countries}
                        value={country}
                        onValueChange={setCountry}
                        searchPlaceholder={t('common.searchPlaceholder')}
                        emptyText={t('common.noResults')}
                        aria-label={t('settings.region.country')}
                    />
                ) : (
                    <p
                        id="company-region"
                        className="flex h-9 items-center rounded-md border bg-muted/40 px-3 text-sm"
                    >
                        {countryName(region.country, locale)}
                    </p>
                )}
            </Row>
            {region.locked && (
                <p className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Lock className="mt-0.5 size-4 shrink-0" />
                    <span>
                        {t('settings.region.locked')}{' '}
                        <Link
                            href="/support/new"
                            className="font-medium text-primary underline underline-offset-2"
                        >
                            {t('settings.region.contactSupport')}
                        </Link>
                    </span>
                </p>
            )}
            {editable && country !== region.country && (
                <p className="text-sm text-muted-foreground">
                    {t('settings.region.changeNote')}
                </p>
            )}
        </Section>
    );
}
