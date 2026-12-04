'use client';

import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { useT } from '@/i18n/client';
import { PLAN_PAGE } from '@/lib/plan';

/**
 * Says that Messora AI answers (paid with AI credits) where no own AI key
 * is in use, with the way to one: the providers page, or the plan page when
 * the plan has no own keys.
 */
export function SystemAINotice({
    available,
    byo,
    canManage,
    link = true,
}: {
    available: boolean;
    /** The plan includes the company's own AI keys. */
    byo: boolean;
    canManage: boolean;
    /** Off where the page itself shows how to add a key. */
    link?: boolean;
}) {
    const t = useT();
    return (
        <div
            className="rounded-2xl border bg-linear-to-br from-primary/5 to-transparent p-4"
            data-testid="system-ai"
        >
            <p className="flex items-center gap-2 font-medium">
                <Sparkles
                    className="size-4 shrink-0 text-primary"
                    aria-hidden
                />
                {t('ai.system.name')}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
                {t(available ? 'ai.system.hint' : 'ai.system.unavailable')}
            </p>
            {link && (
                <p className="mt-2 text-sm text-muted-foreground">
                    {t(byo ? 'ai.system.ownHint' : 'plans.ai.ownLocked')}{' '}
                    {(byo ? canManage : true) && (
                        <Link
                            href={byo ? '/settings/ai/providers' : PLAN_PAGE}
                            className="font-medium text-primary underline-offset-4 hover:underline"
                        >
                            {t(byo ? 'ai.system.addKey' : 'plans.upgrade.link')}
                        </Link>
                    )}
                </p>
            )}
        </div>
    );
}
