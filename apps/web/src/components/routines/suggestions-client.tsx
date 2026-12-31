'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { addedLines } from '@/lib/routines';
import type { Schemas } from '@/lib/types';
import { applySuggestionAction, decideSuggestionAction } from './actions';

type Suggestion = Schemas['AIProfileSuggestion'];

/**
 * Ora's texts for the AI profiles: the instructions now and with the
 * suggestion side by side. Only a person applies one.
 */
export function SuggestionsClient({ list }: { list: Suggestion[] }) {
    const t = useT();
    const open = list.filter((s) => s.status === 'open');
    const earlier = list.filter((s) => s.status !== 'open');
    return (
        <div className="grid gap-8" data-testid="profile-suggestions">
            {open.length === 0 && (
                <div className="rounded-2xl border border-dashed p-6 text-center">
                    <p className="font-medium">
                        {t('routines.suggestions.empty')}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {t('routines.suggestions.emptyHint')}
                    </p>
                    <Button asChild variant="outline" className="mt-4">
                        <Link href="/assistant/routines">
                            {t('routines.link')}
                        </Link>
                    </Button>
                </div>
            )}
            {open.map((s) => (
                // The text now is part of the key: a changed profile starts anew.
                <SuggestionCard key={s.id + s.current_text} s={s} />
            ))}
            {earlier.length > 0 && (
                <section className="grid gap-4">
                    <h2 className="font-semibold">
                        {t('routines.suggestions.earlier')}
                    </h2>
                    {earlier.map((s) => (
                        <SuggestionCard key={s.id + s.status} s={s} />
                    ))}
                </section>
            )}
        </div>
    );
}

function SuggestionCard({ s }: { s: Suggestion }) {
    const t = useT();
    const date = useFormatDateTime();
    const router = useRouter();
    const [busy, start] = useTransition();
    const [text, setText] = useState(s.new_text);
    const [editing, setEditing] = useState(false);
    const open = s.status === 'open';
    const diff = addedLines(s.current_text, text);
    // Also after a refusal: the profile may have changed meanwhile.
    const act = (fn: () => Promise<unknown>) =>
        start(async () => {
            await fn();
            router.refresh();
        });
    return (
        <Card data-testid="profile-suggestion" data-status={s.status}>
            <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                    {s.profile_name}
                    <Badge variant={open ? 'default' : 'outline'}>
                        {t(`routines.suggestions.status.${s.status}`)}
                    </Badge>
                </CardTitle>
                <CardDescription>
                    {t('routines.suggestions.question')}: “{s.question}” ·{' '}
                    {t('routines.suggestions.asked', { count: s.asked })}
                    {s.decided_at && (
                        <>
                            <br />
                            {t('routines.suggestions.decided', {
                                name: s.decided_by_name ?? '—',
                                when: date(s.decided_at),
                            })}
                        </>
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                <div className="grid gap-4 md:grid-cols-2">
                    <section>
                        <h3 className="mb-1 text-sm font-medium">
                            {t('routines.suggestions.current')}
                        </h3>
                        <div className="max-h-80 overflow-y-auto rounded-xl border bg-muted/30 p-3 text-sm break-words whitespace-pre-wrap">
                            {s.current_text || '—'}
                        </div>
                    </section>
                    <section>
                        <h3 className="mb-1 text-sm font-medium">
                            {t('routines.suggestions.new')}
                        </h3>
                        {editing ? (
                            <Textarea
                                autoFocus
                                rows={12}
                                className="max-h-80"
                                aria-label={t('routines.suggestions.new')}
                                value={text}
                                onChange={(e) => setText(e.target.value)}
                            />
                        ) : (
                            <div
                                className="max-h-80 overflow-y-auto rounded-xl border p-3 text-sm break-words whitespace-pre-wrap"
                                data-testid="suggestion-new"
                            >
                                {diff.pieces.map((p, i) => (
                                    <span key={i}>
                                        {i > 0 && '\n'}
                                        {p.added ? (
                                            <ins className="rounded bg-success/15 no-underline">
                                                {p.text}
                                            </ins>
                                        ) : (
                                            p.text
                                        )}
                                    </span>
                                ))}
                            </div>
                        )}
                        {diff.removed.length > 0 && (
                            <p className="mt-2 text-xs break-words text-destructive">
                                {t('routines.suggestions.removedText', {
                                    text: diff.removed.join(' '),
                                })}
                            </p>
                        )}
                    </section>
                </div>
                <section className="text-sm">
                    <h3 className="mb-1 font-medium">
                        {t('routines.suggestions.sources')}
                    </h3>
                    {s.sources.length === 0 ? (
                        <p className="text-muted-foreground">
                            {t('routines.suggestions.noSources')}
                        </p>
                    ) : (
                        <ul className="space-y-1">
                            {s.sources.map((x) => (
                                <li key={x.conversation_id}>
                                    <Link
                                        className="underline underline-offset-2"
                                        href={`/inbox?status=all&c=${x.conversation_id}`}
                                        aria-label={`${t('routines.suggestions.openConversation')}: ${x.question}`}
                                    >
                                        “{x.question}”
                                    </Link>{' '}
                                    <span className="text-muted-foreground">
                                        {date(x.asked_at)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
                {open && (
                    <div className="flex flex-wrap gap-2">
                        <Button
                            disabled={busy || text.trim() === ''}
                            onClick={() =>
                                act(async () =>
                                    notify(
                                        await applySuggestionAction(
                                            s.id,
                                            {
                                                current_text: s.current_text,
                                                new_text: text,
                                            },
                                            s.profile_name,
                                        ),
                                    ),
                                )
                            }
                        >
                            {t('routines.suggestions.apply')}
                        </Button>
                        {!editing && (
                            <Button
                                variant="outline"
                                disabled={busy}
                                onClick={() => setEditing(true)}
                            >
                                {t('routines.suggestions.edit')}
                            </Button>
                        )}
                        <Button
                            variant="ghost"
                            disabled={busy}
                            onClick={() =>
                                act(async () =>
                                    notify(
                                        await decideSuggestionAction(
                                            s.id,
                                            'dismiss',
                                        ),
                                    ),
                                )
                            }
                        >
                            {t('routines.suggestions.dismiss')}
                        </Button>
                    </div>
                )}
                {s.status === 'applied' &&
                    (s.can_undo ? (
                        <Button
                            variant="outline"
                            className="justify-self-start"
                            disabled={busy}
                            onClick={() =>
                                act(async () =>
                                    notify(
                                        await decideSuggestionAction(
                                            s.id,
                                            'undo',
                                        ),
                                    ),
                                )
                            }
                        >
                            {t('routines.suggestions.undo')}
                        </Button>
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            {t('routines.suggestions.cannotUndo')}
                        </p>
                    ))}
            </CardContent>
        </Card>
    );
}
