'use client';

import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { LanguageOption } from '@/components/language-option';
import { Segmented } from '@/components/ui/segmented';
import { locales, type Locale } from '@/i18n/config';
import { useT } from '@/i18n/client';
import {
    THEMES,
    useAdminLocale,
    useAdminTheme,
    type AdminTheme,
} from '../appearance';

/** Language and colour scheme, each a single click. */
export function AppearanceCard({ locale }: { locale: Locale }) {
    const t = useT();
    const { theme, setTheme } = useAdminTheme();
    const { pending, setLocale } = useAdminLocale();
    return (
        <Card data-testid="account-appearance">
            <CardHeader>
                <CardTitle>{t('signin.admin.accountAppearance')}</CardTitle>
                <CardDescription>
                    {t('signin.admin.accountAppearanceHint')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                <div className="grid justify-items-start gap-2">
                    <p className="font-medium">{t('admin.shell.language')}</p>
                    <Segmented<Locale>
                        aria-label={t('admin.shell.language')}
                        value={locale}
                        disabled={pending}
                        onValueChange={setLocale}
                        options={locales.map((l) => ({
                            value: l,
                            label: <LanguageOption locale={l} />,
                            testId: `account-language-${l}`,
                        }))}
                    />
                </div>
                <div className="grid justify-items-start gap-2">
                    <p className="font-medium">{t('common.theme')}</p>
                    <Segmented<AdminTheme>
                        aria-label={t('common.theme')}
                        value={theme ?? ('' as AdminTheme)}
                        onValueChange={setTheme}
                        options={THEMES.map((o) => ({
                            value: o.value,
                            label: t(o.label),
                            icon: <o.icon />,
                            testId: `account-theme-${o.value}`,
                        }))}
                    />
                </div>
            </CardContent>
        </Card>
    );
}
