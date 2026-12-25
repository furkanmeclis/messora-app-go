'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { TextField } from '@/components/forms';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { FileDrop } from '@/components/ui/file-drop';
import { NumberField } from '@/components/ui/number-field';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import { isProblem, plainText, problemText } from '@/lib/knowledge';
import { sendFile } from '@/lib/send-file';
import type { Schemas } from '@/lib/types';
import { createSourceAction, previewAction } from '../actions';
import { RefreshSelect } from '../refresh-select';
import { KIND_ICONS, type Source } from '../source-ui';

type Kind = Source['kind'];
type Refresh = Source['refresh_every'];

/** The form of a new source; a website can be previewed first. */
export function SourceForm() {
    const t = useT();
    const router = useRouter();
    const [kind, setKind] = useState<Kind>('website');
    const [url, setUrl] = useState('');
    const [scope, setScope] = useState<'page' | 'site'>('site');
    const [pageLimit, setPageLimit] = useState(50);
    const [refresh, setRefresh] = useState<Refresh>('weekly');
    const [name, setName] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [error, setError] = useState<{ field: string; text: string }>();
    const [preview, setPreview] = useState<Schemas['KnowledgePreview']>();
    const [saving, save] = useTransition();
    const [looking, look] = useTransition();

    const site = { url, scope, page_limit: pageLimit };
    /** A changed address or scope makes the preview wrong. */
    const change =
        <T,>(set: (v: T) => void) =>
        (v: T) => {
            set(v);
            setPreview(undefined);
            setError(undefined);
        };
    const failed = (r: { fieldErrors?: Record<string, string> }) => {
        const [field, text] = Object.entries(r.fieldErrors ?? {})[0] ?? [];
        if (field !== undefined && text) setError({ field, text });
        return !!text;
    };

    const showPreview = () =>
        look(async () => {
            setError(undefined);
            const r = await previewAction(site);
            if (r.ok) setPreview(r.data);
            else if (!failed(r)) notify(r);
        });

    const upload = async () => {
        if (!file) {
            setError({ field: 'file', text: t('knowledge.form.chooseFile') });
            return;
        }
        const q = new URLSearchParams({ filename: file.name, name });
        const r = await sendFile<Source>(`/bff/knowledge-upload?${q}`, file);
        if (r.ok) {
            toast.success(t('knowledge.created'));
            router.push(`/ai-knowledge/${r.data.id}`);
        } else {
            setError({
                field: 'file',
                text: isProblem(t, r.detail)
                    ? problemText(t, r.detail!)
                    : (r.message ?? t('knowledge.problems.other')),
            });
        }
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        save(async () => {
            setError(undefined);
            if (kind === 'file') return upload();
            const r = await createSourceAction(
                kind === 'faq'
                    ? { kind, name }
                    : {
                          kind,
                          ...site,
                          page_limit: scope === 'site' ? pageLimit : undefined,
                          name: name || undefined,
                          refresh_every: refresh,
                      },
            );
            if (r.ok) {
                notify(r);
                router.push(`/ai-knowledge/${r.data.id}`);
            } else if (!failed(r)) notify(r);
        });
    };
    const errorOf = (field: string) =>
        error?.field === field ? error.text : undefined;

    return (
        <form
            onSubmit={submit}
            className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
        >
            <Card>
                <CardContent className="grid gap-5">
                    <Field>
                        <FieldLabel id="kind-label">
                            {t('knowledge.form.kind')}
                        </FieldLabel>
                        <RadioCards
                            aria-labelledby="kind-label"
                            value={kind}
                            onValueChange={change((v: string) =>
                                setKind(v as Kind),
                            )}
                        >
                            {(['website', 'file', 'faq'] as const).map((k) => {
                                const Icon = KIND_ICONS[k];
                                return (
                                    <RadioCard key={k} value={k}>
                                        <span className="flex items-center gap-2 font-medium">
                                            <Icon
                                                className="size-4 text-muted-foreground"
                                                aria-hidden
                                            />
                                            {t(`knowledge.kinds.${k}`)}
                                        </span>
                                        <span className="mt-0.5 block text-muted-foreground">
                                            {t(`knowledge.kindHints.${k}`)}
                                        </span>
                                    </RadioCard>
                                );
                            })}
                        </RadioCards>
                    </Field>
                    {kind === 'website' && (
                        <>
                            <TextField
                                label={t('knowledge.form.url')}
                                name="url"
                                inputMode="url"
                                autoCapitalize="none"
                                autoCorrect="off"
                                spellCheck={false}
                                placeholder="https://www.example.com"
                                required
                                maxLength={2000}
                                value={url}
                                onChange={(e) => change(setUrl)(e.target.value)}
                                error={errorOf('url')}
                            />
                            <Field>
                                <FieldLabel>
                                    {t('knowledge.form.scope')}
                                </FieldLabel>
                                <Segmented
                                    aria-label={t('knowledge.form.scope')}
                                    fill
                                    value={scope}
                                    onValueChange={change(setScope)}
                                    options={[
                                        {
                                            value: 'site',
                                            label: t(
                                                'knowledge.form.scopeSite',
                                            ),
                                        },
                                        {
                                            value: 'page',
                                            label: t(
                                                'knowledge.form.scopePage',
                                            ),
                                        },
                                    ]}
                                />
                                {scope === 'site' && (
                                    <FieldDescription>
                                        {t('knowledge.form.scopeSiteHint')}
                                    </FieldDescription>
                                )}
                            </Field>
                            <div className="grid gap-5 sm:grid-cols-2">
                                {scope === 'site' && (
                                    <Field>
                                        <FieldLabel htmlFor="page-limit">
                                            {t('knowledge.form.pageLimit')}
                                        </FieldLabel>
                                        <NumberField
                                            id="page-limit"
                                            min={1}
                                            max={1000}
                                            step={10}
                                            value={pageLimit}
                                            onValueChange={(v) => {
                                                // Leaving the field reports
                                                // its value even unchanged.
                                                if (v !== pageLimit)
                                                    change(setPageLimit)(
                                                        v ?? 50,
                                                    );
                                            }}
                                        />
                                    </Field>
                                )}
                                <RefreshSelect
                                    value={refresh}
                                    onChange={setRefresh}
                                />
                            </div>
                        </>
                    )}
                    {kind === 'file' && (
                        <Field data-invalid={!!errorOf('file') || undefined}>
                            <FileDrop
                                accept=".pdf,.docx,.txt,.md,.markdown"
                                file={file}
                                onFile={change(setFile)}
                                hint={t('knowledge.kindHints.file')}
                            />
                            {errorOf('file') && (
                                <p
                                    role="alert"
                                    className="text-sm text-destructive"
                                >
                                    {errorOf('file')}
                                </p>
                            )}
                        </Field>
                    )}
                    <TextField
                        label={t(
                            kind === 'faq'
                                ? 'knowledge.form.name'
                                : 'knowledge.form.nameOptional',
                        )}
                        name="name"
                        required={kind === 'faq'}
                        maxLength={200}
                        placeholder={
                            kind === 'faq'
                                ? t('knowledge.form.faqName')
                                : undefined
                        }
                        hint={t('knowledge.form.nameHint')}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        error={errorOf('name')}
                    />
                    <div className="flex flex-wrap gap-2">
                        <Button type="submit" disabled={saving || looking}>
                            {saving && <Spinner />}
                            {t(
                                kind === 'faq'
                                    ? 'knowledge.form.create'
                                    : 'knowledge.form.submit',
                            )}
                        </Button>
                        {kind === 'website' && (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={saving || looking || !url.trim()}
                                onClick={showPreview}
                            >
                                {looking && <Spinner />}
                                {t(
                                    looking
                                        ? 'knowledge.form.previewing'
                                        : 'knowledge.form.preview',
                                )}
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>
            <div aria-live="polite">
                {kind === 'website' && preview && (
                    <Preview preview={preview} scope={scope} />
                )}
            </div>
        </form>
    );
}

/** Which pages would be read, and how the first one reads. */
function Preview({
    preview: p,
    scope,
}: {
    preview: Schemas['KnowledgePreview'];
    scope: 'page' | 'site';
}) {
    const t = useT();
    const more = p.will_read - p.pages.length;
    return (
        <Card data-testid="knowledge-preview">
            <CardHeader>
                <CardTitle>
                    {t('knowledge.form.found', { count: p.will_read })}
                </CardTitle>
                <CardDescription className="break-words">
                    {p.title || p.url}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm">
                {p.found > p.will_read && (
                    <Alert>
                        <AlertDescription>
                            {t('knowledge.form.foundMore', { found: p.found })}
                        </AlertDescription>
                    </Alert>
                )}
                {scope === 'site' && p.found_by !== 'sitemap' && (
                    <p className="text-muted-foreground">
                        {t('knowledge.form.byLinks')}
                    </p>
                )}
                {scope === 'site' && (
                    <ul
                        className="max-h-60 list-disc overflow-y-auto rounded-lg border py-2 pr-3 pl-7 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                        tabIndex={0}
                        aria-label={t('knowledge.usage.pages')}
                    >
                        {p.pages.map((u) => (
                            <li key={u} className="break-all">
                                {u}
                            </li>
                        ))}
                        {more > 0 && (
                            <li className="list-none text-muted-foreground">
                                {t('knowledge.form.morePages', { count: more })}
                            </li>
                        )}
                    </ul>
                )}
                <div className="grid gap-1.5">
                    <h3 className="font-medium">
                        {t('knowledge.form.firstText')}
                    </h3>
                    <p className="rounded-lg bg-muted/50 p-3 break-words whitespace-pre-line text-muted-foreground">
                        {plainText(p.excerpt) ||
                            problemText(t, p.problem ?? 'empty')}
                    </p>
                </div>
            </CardContent>
        </Card>
    );
}
