'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { plainText } from '@/lib/knowledge';
import type { Schemas } from '@/lib/types';
import { askAction } from './actions';
import { KIND_ICONS } from './source-ui';

/** Tries a question as an AI profile: the answer and what it rests on. */
export function AskPanel({
    profiles,
}: {
    profiles: Schemas['KnowledgeProfile'][];
}) {
    const t = useT();
    const usable = profiles.filter((p) => p.enabled);
    const [profile, setProfile] = useState(usable[0]?.id ?? '');
    const [question, setQuestion] = useState('');
    const [answer, setAnswer] = useState<Schemas['KnowledgeAnswer'] | null>(
        null,
    );
    const [pending, start] = useTransition();
    if (usable.length === 0)
        return (
            <Alert>
                <AlertDescription>
                    {t('knowledge.ask.noProfile')}{' '}
                    <Link
                        className="underline"
                        href="/ai-knowledge?tab=profiles"
                    >
                        {t('knowledge.tabs.profiles')}
                    </Link>
                </AlertDescription>
            </Alert>
        );
    return (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <Card>
                <CardContent>
                    <form
                        className="grid gap-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            start(async () => {
                                const r = await askAction({
                                    profile_id: profile,
                                    question,
                                });
                                if (notify(r)) setAnswer(r.data);
                            });
                        }}
                    >
                        <Field>
                            <FieldLabel htmlFor="ask-profile">
                                {t('knowledge.ask.profile')}
                            </FieldLabel>
                            <Select value={profile} onValueChange={setProfile}>
                                <SelectTrigger id="ask-profile">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {usable.map((p) => (
                                        <SelectItem key={p.id} value={p.id}>
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="ask-question">
                                {t('knowledge.columns.question')}
                            </FieldLabel>
                            <Textarea
                                id="ask-question"
                                required
                                rows={3}
                                maxLength={1000}
                                value={question}
                                placeholder={t('knowledge.ask.placeholder')}
                                onChange={(e) => setQuestion(e.target.value)}
                            />
                            <FieldDescription>
                                {t('knowledge.ask.hint')}
                            </FieldDescription>
                        </Field>
                        <Button
                            type="submit"
                            className="w-fit"
                            disabled={pending || !question.trim()}
                        >
                            {pending && <Spinner />}
                            {t('knowledge.ask.submit')}
                        </Button>
                    </form>
                </CardContent>
            </Card>
            <div aria-live="polite">{answer && <Answer answer={answer} />}</div>
        </div>
    );
}

function Answer({ answer: a }: { answer: Schemas['KnowledgeAnswer'] }) {
    const t = useT();
    return (
        <Card data-testid="knowledge-answer">
            <CardContent className="grid gap-4">
                <div className="grid gap-2">
                    <h2 className="text-sm font-medium text-muted-foreground">
                        {t('knowledge.ask.answer')}
                    </h2>
                    <p className="whitespace-pre-wrap">
                        {a.reply || t('knowledge.ask.noReply')}
                    </p>
                    {a.escalate && (
                        <Badge variant="outline">
                            {t('knowledge.ask.escalate')}
                        </Badge>
                    )}
                </div>
                <div className="grid gap-2">
                    <h2 className="text-sm font-medium text-muted-foreground">
                        {t('knowledge.ask.passages')}
                    </h2>
                    {a.passages.length === 0 && (
                        <p className="text-sm">
                            {t(
                                a.searched
                                    ? 'knowledge.ask.nothingFound'
                                    : 'knowledge.ask.notSearched',
                            )}
                        </p>
                    )}
                    <ul className="grid gap-2">
                        {a.passages.map((p, i) => {
                            const Icon =
                                KIND_ICONS[
                                    p.source_kind as keyof typeof KIND_ICONS
                                ] ?? KIND_ICONS.file;
                            return (
                                <li
                                    key={i}
                                    className="rounded-lg border p-3 text-sm"
                                >
                                    <div className="mb-1 flex flex-wrap items-center gap-2">
                                        <Icon className="size-4 shrink-0 text-muted-foreground" />
                                        <Link
                                            href={`/ai-knowledge/${p.source_id}`}
                                            className="min-w-0 font-medium break-words hover:underline"
                                        >
                                            {p.source_name}
                                            {p.title &&
                                                p.title !== p.source_name &&
                                                ` · ${p.title}`}
                                        </Link>
                                        {p.used && (
                                            <Badge className="border-success/40 bg-success/10 text-success">
                                                {t('knowledge.ask.used')}
                                            </Badge>
                                        )}
                                    </div>
                                    <p className="line-clamp-6 break-words whitespace-pre-wrap text-muted-foreground">
                                        {plainText(p.text)}
                                    </p>
                                </li>
                            );
                        })}
                    </ul>
                </div>
                <p className="text-xs text-muted-foreground">
                    {t('knowledge.ask.credits', { count: a.credits })}
                </p>
            </CardContent>
        </Card>
    );
}
