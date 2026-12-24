'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { LanguageFlag, LanguageOption } from '@/components/language-option';
import { notify } from '@/components/notify';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLocale, useT } from '@/i18n/client';
import { localeNames, locales } from '@/i18n/config';
import { setLanguageAction } from './actions';

/** The panel's language, in the top bar. */
export function LanguageMenu({ className }: { className?: string }) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const [busy, start] = useTransition();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className={className}
                disabled={busy}
                aria-label={`${t('common.language')}: ${localeNames[locale]}`}
                data-testid="language-menu"
            >
                <LanguageFlag locale={locale} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
                {locales.map((l) => (
                    <DropdownMenuItem
                        key={l}
                        onSelect={() =>
                            start(async () => {
                                if (notify(await setLanguageAction(l)))
                                    router.refresh();
                            })
                        }
                    >
                        <LanguageOption locale={l} />
                        {l === locale && <Check className="ml-auto size-4" />}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
