'use client';

import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { TextField } from '@/components/forms';
import { notify } from '@/components/notify';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    addAnswerAction,
    approveAnswerAction,
    checkAnswerAction,
    rejectAnswerAction,
} from './actions';
import { FormDialog } from './form-dialog';
import type { Source } from './source-ui';

const NEW = 'new';

/**
 * From an unanswered question to a question with an answer, in two steps:
 * write it, then see what will be added. Who manages the knowledge base
 * reviews a colleague's waiting answer in the same dialog.
 */
export function AnswerDialog({
    question: q,
    lists,
    canManage,
    onClose,
}: {
    question: Schemas['UnansweredQuestion'];
    lists: Source[];
    canManage: boolean;
    onClose: () => void;
}) {
    const t = useT();
    const waiting = q.answer?.status === 'pending' ? q.answer : null;
    const review = canManage ? waiting : null;
    const [list, setList] = useState(lists[0]?.id ?? NEW);
    const [name, setName] = useState(t('knowledge.unanswered.listName'));
    const [question, setQuestion] = useState(q.answer?.question ?? q.question);
    const [answer, setAnswer] = useState(q.answer?.answer ?? '');
    const [scope, setScope] = useState<'general' | 'customer'>('general');
    const [check, setCheck] = useState<Schemas['QuestionAnswerCheck'] | null>(
        null,
    );
    const [rejecting, setRejecting] = useState(false);
    const [reason, setReason] = useState('');
    const place = !canManage
        ? {}
        : list === NEW
          ? { list_name: name }
          : { source_id: list };

    if (review && rejecting)
        return (
            <FormDialog
                key="reject"
                title={t('knowledge.answering.reject')}
                description={review.question}
                submitLabel={t('knowledge.answering.reject')}
                onClose={onClose}
                onSubmit={async () =>
                    notify(await rejectAnswerAction(review.id, reason))
                }
            >
                <Field>
                    <FieldLabel htmlFor="reject-reason">
                        {t('knowledge.answering.reason')}
                    </FieldLabel>
                    <Textarea
                        id="reject-reason"
                        autoFocus
                        rows={3}
                        maxLength={1000}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                    />
                </Field>
            </FormDialog>
        );

    if (check)
        return (
            <FormDialog
                key="check"
                title={t('knowledge.answering.checkTitle')}
                description={t('knowledge.answering.checkHint')}
                submitLabel={t(
                    review
                        ? 'knowledge.answering.approve'
                        : check.needs_approval
                          ? 'knowledge.answering.send'
                          : 'knowledge.answering.add',
                )}
                onClose={onClose}
                onSubmit={async () => {
                    const body = {
                        question: check.question,
                        answer: check.answer,
                        accepted_warnings: check.warnings,
                        ...place,
                    };
                    return notify(
                        review
                            ? await approveAnswerAction(review.id, body)
                            : await addAnswerAction(
                                  q.id,
                                  { ...body, scope },
                                  check.needs_approval,
                              ),
                    );
                }}
            >
                <div
                    data-testid="answer-preview"
                    className="rounded-lg border bg-muted/40 p-3 text-sm"
                >
                    <p className="font-medium break-words">{check.question}</p>
                    <p className="mt-1 break-words whitespace-pre-wrap">
                        {check.answer}
                    </p>
                    {canManage && (
                        <p className="mt-2 text-muted-foreground">
                            {t('knowledge.answering.goesTo', {
                                list: check.list_name,
                            })}
                        </p>
                    )}
                </div>
                {check.warnings.length > 0 && (
                    <Alert data-testid="answer-warnings">
                        <TriangleAlert />
                        <AlertTitle>
                            {t('knowledge.answering.warnings.title')}
                        </AlertTitle>
                        <AlertDescription>
                            {check.warnings.map((w) => (
                                <p key={w}>
                                    {t(`knowledge.answering.warnings.${w}`)}
                                </p>
                            ))}
                        </AlertDescription>
                    </Alert>
                )}
                {canManage && check.unused_by.length > 0 && (
                    <p className="text-sm text-muted-foreground">
                        {t('knowledge.answering.unusedBy', {
                            profiles: check.unused_by
                                .map((p) => p.name)
                                .join(', '),
                        })}
                    </p>
                )}
                {check.needs_approval && (
                    <p className="text-sm text-muted-foreground">
                        {t('knowledge.answering.needsApproval')}
                    </p>
                )}
                <Button
                    type="button"
                    variant="link"
                    className="justify-self-start px-0"
                    onClick={() => setCheck(null)}
                >
                    {t('common.edit')}
                </Button>
            </FormDialog>
        );

    return (
        <FormDialog
            key="write"
            title={t(
                review
                    ? 'knowledge.unanswered.review'
                    : 'knowledge.unanswered.answer',
            )}
            description={
                review
                    ? t('knowledge.answering.reviewHint', {
                          name:
                              review.written_by?.name ??
                              t('knowledge.answers.nobody'),
                      })
                    : undefined
            }
            submitLabel={t('knowledge.answering.check')}
            onClose={onClose}
            onSubmit={async () => {
                if (scope === 'customer') return false;
                const r = await checkAnswerAction(q.id, {
                    question,
                    answer,
                    ...place,
                });
                if (notify(r)) setCheck(r.data);
                return false;
            }}
        >
            {q.answer?.status === 'rejected' && (
                <p className="text-sm text-destructive">
                    {t('knowledge.answering.rejectedBecause', {
                        reason: q.answer.reason || '–',
                    })}
                </p>
            )}
            <TextField
                label={t('knowledge.entries.question')}
                name="question"
                required
                maxLength={500}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
            />
            <Field>
                <FieldLabel htmlFor="answer">
                    {t('knowledge.entries.answer')}
                </FieldLabel>
                <Textarea
                    id="answer"
                    required
                    autoFocus
                    rows={5}
                    maxLength={8000}
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                />
                <FieldDescription>
                    {t('knowledge.form.rights')}
                </FieldDescription>
            </Field>
            {!review && (
                <Field>
                    <FieldLabel id="answer-scope">
                        {t('knowledge.answering.scope')}
                    </FieldLabel>
                    <RadioCards
                        aria-labelledby="answer-scope"
                        className="sm:grid-cols-2"
                        value={scope}
                        onValueChange={(x) => setScope(x as typeof scope)}
                    >
                        {(['general', 'customer'] as const).map((x) => (
                            <RadioCard key={x} value={x}>
                                {t(`knowledge.answering.${x}`)}
                            </RadioCard>
                        ))}
                    </RadioCards>
                    {scope === 'customer' && (
                        <p role="alert" className="text-sm text-destructive">
                            {t('knowledge.answering.customerHint')}
                        </p>
                    )}
                </Field>
            )}
            {canManage && lists.length > 0 && (
                <Field>
                    <FieldLabel htmlFor="answer-list">
                        {t('knowledge.unanswered.list')}
                    </FieldLabel>
                    <Select value={list} onValueChange={setList}>
                        <SelectTrigger id="answer-list">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {lists.map((l) => (
                                <SelectItem key={l.id} value={l.id}>
                                    {l.name}
                                </SelectItem>
                            ))}
                            <SelectItem value={NEW}>
                                {t('knowledge.unanswered.newList')}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </Field>
            )}
            {canManage && list === NEW && (
                <TextField
                    label={t('knowledge.unanswered.newListName')}
                    name="list_name"
                    required
                    maxLength={200}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />
            )}
            {review && (
                <Button
                    type="button"
                    variant="link"
                    className="justify-self-start px-0 text-destructive"
                    onClick={() => setRejecting(true)}
                >
                    {t('knowledge.answering.reject')}
                </Button>
            )}
        </FormDialog>
    );
}
