'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { TextField } from '@/components/forms';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { FileDrop } from '@/components/ui/file-drop';
import { NumberField } from '@/components/ui/number-field';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { isProblem, problemText } from '@/lib/knowledge';
import { sendFile } from '@/lib/send-file';
import type { Schemas } from '@/lib/types';
import { saveEntryAction, updateSourceAction } from '../actions';
import { RefreshSelect } from '../refresh-select';
import type { Source } from '../source-ui';

/** A dialog with a form, closed when saving worked. */
function FormDialog({
    title,
    description,
    submitLabel,
    onSubmit,
    onClose,
    done,
    children,
}: {
    title: string;
    description?: string;
    submitLabel: string;
    /** Resolves with whether the dialog is done. */
    onSubmit: () => Promise<boolean>;
    onClose: () => void;
    /** Nothing is left to cancel. */
    done?: boolean;
    children: React.ReactNode;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
                {...(description ? {} : { 'aria-describedby': undefined })}
            >
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        start(async () => {
                            if (await onSubmit()) onClose();
                            router.refresh();
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        {description && (
                            <DialogDescription>{description}</DialogDescription>
                        )}
                    </DialogHeader>
                    {children}
                    <DialogFooter>
                        {!done && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={onClose}
                            >
                                {t('common.cancel')}
                            </Button>
                        )}
                        <Button type="submit" disabled={pending}>
                            {pending && <Spinner />}
                            {submitLabel}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** The name, and for a website how it is read again. */
export function SettingsDialog({
    source: s,
    onClose,
}: {
    source: Source;
    onClose: () => void;
}) {
    const t = useT();
    const [name, setName] = useState(s.name);
    const [refresh, setRefresh] = useState(s.refresh_every);
    const [limit, setLimit] = useState(s.page_limit ?? 1);
    const website = s.kind === 'website';
    return (
        <FormDialog
            title={t('knowledge.edit')}
            submitLabel={t('common.save')}
            onClose={onClose}
            onSubmit={async () =>
                notify(
                    await updateSourceAction(s.id, {
                        name,
                        ...(website && { refresh_every: refresh }),
                        ...(s.scope === 'site' && { page_limit: limit }),
                    }),
                )
            }
        >
            <TextField
                label={t('knowledge.form.name')}
                name="name"
                required
                maxLength={200}
                value={name}
                onChange={(e) => setName(e.target.value)}
                hint={t('knowledge.form.nameHint')}
            />
            {website && <RefreshSelect value={refresh} onChange={setRefresh} />}
            {s.scope === 'site' && (
                <Field>
                    <FieldLabel htmlFor="page-limit">
                        {t('knowledge.form.pageLimit')}
                    </FieldLabel>
                    <NumberField
                        id="page-limit"
                        min={1}
                        max={1000}
                        step={10}
                        value={limit}
                        onValueChange={(v) => setLimit(v ?? 1)}
                    />
                </Field>
            )}
        </FormDialog>
    );
}

/** A question with its answer. */
export function EntryDialog({
    source,
    entry,
    onClose,
}: {
    source: string;
    entry: Schemas['KnowledgeDocument'] | null;
    onClose: () => void;
}) {
    const t = useT();
    const [question, setQuestion] = useState(entry?.title ?? '');
    const [answer, setAnswer] = useState(entry?.text ?? '');
    return (
        <FormDialog
            title={t(
                entry ? 'knowledge.entries.edit' : 'knowledge.entries.add',
            )}
            submitLabel={t('common.save')}
            onClose={onClose}
            onSubmit={async () =>
                notify(
                    await saveEntryAction(source, entry?.id ?? null, {
                        question,
                        answer,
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
                hint={t('knowledge.entries.questionHint')}
            />
            <Field>
                <FieldLabel htmlFor="entry-answer">
                    {t('knowledge.entries.answer')}
                </FieldLabel>
                <Textarea
                    id="entry-answer"
                    required
                    maxLength={8000}
                    rows={7}
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                />
            </Field>
        </FormDialog>
    );
}

/** Questions from a CSV file; rows that were left out are listed. */
export function ImportDialog({
    source,
    onClose,
}: {
    source: string;
    onClose: () => void;
}) {
    const t = useT();
    const [file, setFile] = useState<File | null>(null);
    const [error, setError] = useState('');
    const [result, setResult] = useState<Schemas['KnowledgeImport']>();
    const submit = async () => {
        if (result) return true;
        setError('');
        if (!file) {
            setError(t('knowledge.form.chooseFile'));
            return false;
        }
        const r = await sendFile<Schemas['KnowledgeImport']>(
            `/bff/knowledge-upload?list=${source}`,
            file,
        );
        if (r.ok) setResult(r.data);
        else
            setError(
                isProblem(t, r.detail)
                    ? problemText(t, r.detail!)
                    : (r.message ?? t('knowledge.problems.other')),
            );
        return false;
    };
    return (
        <FormDialog
            title={t('knowledge.import.title')}
            description={t('knowledge.import.hint')}
            submitLabel={t(result ? 'common.close' : 'knowledge.import.submit')}
            onClose={onClose}
            onSubmit={submit}
            done={!!result}
        >
            {result ? (
                <div className="grid gap-3" role="status">
                    <p>
                        {t('knowledge.import.done', {
                            added: result.added,
                            updated: result.updated,
                            unchanged: result.unchanged,
                            skipped: result.skipped,
                        })}
                    </p>
                    {result.errors.length > 0 && (
                        <ul className="grid max-h-48 gap-1 overflow-y-auto text-muted-foreground">
                            {result.errors.map((e) => (
                                <li key={`${e.row}-${e.code}`}>
                                    {t('knowledge.import.row', {
                                        row: e.row,
                                        problem: problemText(t, e.code),
                                    })}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            ) : (
                <FileDrop
                    accept=".csv,.tsv,.txt,text/csv"
                    file={file}
                    onFile={setFile}
                    compact
                />
            )}
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
        </FormDialog>
    );
}
