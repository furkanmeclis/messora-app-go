'use client';

import { createContext, useContext } from 'react';
import { CircleHelp } from 'lucide-react';
import { useLocale, useT } from '@/i18n/client';
import { helpLink, type HelpArticle } from '@/lib/help';
import { cn } from '@/lib/utils';

/** The platform's help-center address (`branding.help_url`), set by the panel layout. */
const HelpCenter = createContext('');

export function HelpCenterProvider({
    url,
    children,
}: {
    url: string;
    children: React.ReactNode;
}) {
    return <HelpCenter.Provider value={url}>{children}</HelpCenter.Provider>;
}

/** The help center, or one of its articles, in the screen's language ('' without one). */
export function useHelpLink(article?: HelpArticle): string {
    const base = useContext(HelpCenter);
    const locale = useLocale();
    return helpLink(base, locale, article);
}

/** "Learn more in the help center", opening the article in a new tab. */
export function HelpLink({
    article,
    className,
}: {
    article: HelpArticle;
    className?: string;
}) {
    const t = useT();
    const href = useHelpLink(article);
    if (!href) return null;
    return (
        <a
            href={href}
            target="_blank"
            rel="noopener"
            data-help-article={article}
            className={cn(
                'inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline',
                className,
            )}
        >
            <CircleHelp className="size-4" />
            {t('support.help.learnMore')}
        </a>
    );
}
