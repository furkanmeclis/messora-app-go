'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircleQuestion, MessagesSquare, Plus, X } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { TextField } from '@/components/forms';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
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
import { answerQuestionAction, dismissQuestionAction } from './actions';
import { FormDialog } from './form-dialog';
import type { Source } from './source-ui';

type Question = Schemas['UnansweredQuestion'];

/** What customers asked and the AI could not answer. */
export function QuestionsTable({
    questions,
    lists,
    canManage,
}: {
    questions: Question[];
    /** The lists of questions an answer can go into. */
    lists: Source[];
    canManage: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const [open, setOpen] = useState<Question | null>(null);
    const [pending, start] = useTransition();
    const dismiss = (q: Question) =>
        start(async () => {
            if (notify(await dismissQuestionAction(q.id))) router.refresh();
        });
    return (
        <>
            <p className="mb-3 text-sm text-muted-foreground">
                {t('knowledge.unanswered.hint')}
            </p>
            <ClientDataTable
                rows={questions}
                rowId={(q) => q.id}
                storageKey="ai-knowledge-questions"
                rowTestId="knowledge-question-row"
                searchText={(q) => q.question}
                searchPlaceholder={t('table.search')}
                empty={
                    <Empty className="py-12">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <MessageCircleQuestion />
                            </EmptyMedia>
                            <EmptyTitle>
                                {t('knowledge.unanswered.empty')}
                            </EmptyTitle>
                            <EmptyDescription>
                                {t('knowledge.unanswered.emptyHint')}
                            </EmptyDescription>
                        </EmptyHeader>
                    </Empty>
                }
                columns={[
                    {
                        id: 'question',
                        header: t('knowledge.columns.question'),
                        hideable: false,
                        cell: (q) => (
                            <span className="block min-w-48 font-medium break-words whitespace-normal">
                                {q.question}
                            </span>
                        ),
                    },
                    {
                        id: 'asked',
                        header: t('knowledge.unanswered.asked'),
                        sortValue: (q) => q.asked,
                        cell: (q) => (
                            <span className="whitespace-nowrap">
                                {t('knowledge.unanswered.times', {
                                    count: q.asked,
                                })}
                            </span>
                        ),
                    },
                    {
                        id: 'last',
                        header: t('knowledge.unanswered.last'),
                        sortValue: (q) => q.last_asked_at,
                        cell: (q) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {formatDateTime(q.last_asked_at)}
                            </span>
                        ),
                    },
                ]}
                rowActions={
                    canManage
                        ? (q) => (
                              <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setOpen(q)}
                              >
                                  <Plus /> {t('knowledge.unanswered.answer')}
                              </Button>
                          )
                        : undefined
                }
                rowMenu={(q) => [
                    [
                        {
                            id: 'conversation',
                            label: t('knowledge.unanswered.conversation'),
                            icon: MessagesSquare,
                            run: () =>
                                router.push(
                                    `/inbox?status=all&c=${q.conversation_id}`,
                                ),
                        },
                        ...(canManage
                            ? [
                                  {
                                      id: 'dismiss',
                                      label: t('knowledge.unanswered.dismiss'),
                                      icon: X,
                                      disabled: pending,
                                      run: () => dismiss(q),
                                  },
                              ]
                            : []),
                    ],
                ]}
            />
            {open && (
                <AnswerDialog
                    question={open}
                    lists={lists}
                    onClose={() => setOpen(null)}
                />
            )}
        </>
    );
}

const NEW = 'new';

/** One step from an unanswered question to a question with an answer. */
function AnswerDialog({
    question: q,
    lists,
    onClose,
}: {
    question: Question;
    lists: Source[];
    onClose: () => void;
}) {
    const t = useT();
    const [list, setList] = useState(lists[0]?.id ?? NEW);
    const [name, setName] = useState(t('knowledge.unanswered.listName'));
    const [question, setQuestion] = useState(q.question);
    const [answer, setAnswer] = useState('');
    return (
        <FormDialog
            title={t('knowledge.unanswered.answer')}
            description={t('knowledge.unanswered.answerHint')}
            submitLabel={t('common.save')}
            onClose={onClose}
            onSubmit={async () =>
                notify(
                    await answerQuestionAction(q.id, {
                        question,
                        answer,
                        ...(list === NEW
                            ? { list_name: name }
                            : { source_id: list }),
                    }),
                )
            }
        >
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
            {lists.length > 0 && (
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
            {list === NEW && (
                <TextField
                    label={t('knowledge.unanswered.newListName')}
                    name="list_name"
                    required
                    maxLength={200}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />
            )}
        </FormDialog>
    );
}
