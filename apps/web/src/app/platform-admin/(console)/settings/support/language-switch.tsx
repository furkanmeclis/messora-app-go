'use client';

import { Segmented } from '@/components/ui/segmented';
import { useT } from '@/i18n/client';
import { localeNames } from '@/i18n/config';
import { SUPPORT_LOCALES, type SupportLocale } from '@/lib/support';
import { cn } from '@/lib/utils';

/**
 * Chooses the language a text is edited in, by its code (the name is the
 * tooltip and accessible name); a dot marks the written ones.
 */
export function LanguageSwitch({
    value,
    onValueChange,
    filled,
    label,
    testId,
}: {
    value: SupportLocale;
    onValueChange: (l: SupportLocale) => void;
    filled: (l: SupportLocale) => boolean;
    label: string;
    testId?: string;
}) {
    const t = useT();
    return (
        <div data-testid={testId}>
            <Segmented
                aria-label={label}
                value={value}
                onValueChange={onValueChange}
                className="[&>button]:px-2"
                options={SUPPORT_LOCALES.map((l) => ({
                    value: l,
                    title: `${localeNames[l]} (${t(
                        filled(l)
                            ? 'support.admin.languages.written'
                            : 'support.admin.languages.empty',
                    )})`,
                    label: (
                        <>
                            <span
                                aria-hidden
                                className={cn(
                                    'size-1.5 rounded-full',
                                    filled(l)
                                        ? 'bg-success'
                                        : 'ring-1 ring-muted-foreground/50',
                                )}
                            />
                            {l.toUpperCase()}
                        </>
                    ),
                }))}
            />
        </div>
    );
}
