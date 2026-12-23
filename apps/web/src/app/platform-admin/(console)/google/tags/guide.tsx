'use client';

import { CircleCheck, CircleDashed, Eye } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '@/i18n/client';
import { tagSetup } from '@/lib/google';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

type State = 'done' | 'todo' | 'check';

const ICON = { done: CircleCheck, todo: CircleDashed, check: Eye };
const TONE = {
    done: 'text-success',
    todo: 'text-warning',
    check: 'text-muted-foreground',
};

/** What the page is for, and what is in place of it. */
export function Guide({ data }: { data: Schemas['PlatformGoogleTags'] }) {
    const t = useT();
    const setup = tagSetup(data);
    const id = data.container.public_id;
    const steps: { key: string; state: State; title: string; text: string }[] =
        [
            {
                key: 'connected',
                state: 'done',
                title: t('google.tags.guide.steps.connected.title'),
                text: t('google.tags.guide.steps.connected.text', {
                    name: data.container.name,
                    id,
                }),
            },
            {
                key: 'website',
                state: 'check',
                title: t('google.tags.guide.steps.website.title'),
                text: t('google.tags.guide.steps.website.text', { id }),
            },
            {
                key: 'tag',
                state: setup.hasTag ? 'done' : 'todo',
                title: t('google.tags.guide.steps.tag.title'),
                text: t('google.tags.guide.steps.tag.text'),
            },
            {
                key: 'published',
                state: setup.published ? 'done' : 'todo',
                title: t('google.tags.guide.steps.published.title'),
                text: t('google.tags.guide.steps.published.text'),
            },
        ];
    return (
        <Card data-testid="gtm-guide">
            <CardHeader className="grid gap-1">
                <CardTitle className="text-sm">
                    {t('google.tags.guide.title')}
                </CardTitle>
                <p className="max-w-3xl text-sm text-muted-foreground">
                    {t('google.tags.guide.intro')}
                </p>
            </CardHeader>
            <CardContent className="grid gap-4">
                <ol className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
                    {steps.map((s) => {
                        const Icon = ICON[s.state];
                        return (
                            <li
                                key={s.key}
                                className="grid content-start gap-1 text-sm"
                                data-testid={`gtm-step-${s.key}`}
                                data-state={s.state}
                            >
                                <span
                                    className={cn(
                                        'flex items-center gap-1.5 text-xs font-medium',
                                        TONE[s.state],
                                    )}
                                >
                                    <Icon aria-hidden className="size-4" />
                                    {t(`google.tags.guide.${s.state}`)}
                                </span>
                                <span className="font-medium">{s.title}</span>
                                <span className="text-xs break-words text-muted-foreground">
                                    {s.text}
                                </span>
                            </li>
                        );
                    })}
                </ol>
                {setup.blocked.length > 0 && (
                    <p
                        className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm"
                        data-testid="gtm-blocked"
                    >
                        {t('google.tags.guide.blocked', {
                            names: setup.blocked.join(', '),
                        })}
                    </p>
                )}
            </CardContent>
        </Card>
    );
}

/** Not connected yet: the steps in Google, in order. */
export function ConnectSteps() {
    const t = useT();
    return (
        <Card data-testid="gtm-connect-steps">
            <CardHeader className="grid gap-1">
                <CardTitle className="text-sm">
                    {t('google.tags.guide.connect.title')}
                </CardTitle>
                <p className="max-w-3xl text-sm text-muted-foreground">
                    {t('google.tags.guide.intro')}
                </p>
            </CardHeader>
            <CardContent>
                <ol className="grid max-w-3xl list-decimal gap-2 pl-5 text-sm marker:text-muted-foreground">
                    {(['account', 'container', 'access', 'ids'] as const).map(
                        (k) => (
                            <li key={k}>
                                {t(`google.tags.guide.connect.${k}`)}
                            </li>
                        ),
                    )}
                </ol>
            </CardContent>
        </Card>
    );
}
