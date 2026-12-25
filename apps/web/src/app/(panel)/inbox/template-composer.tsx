'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, PencilLine, Send, X } from 'lucide-react';
import {
    ParamIssues,
    TemplateParamsEditor,
} from '@/components/template-params';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { TemplateFee } from '../templates/template-fee';
import { goToReply } from './enter-thread';
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { missingFields, prefilled } from '@/lib/template-prefill';
import {
    emptyValues,
    issuesOf,
    paramsFromValues,
    shapeOf,
    templateKey,
    type ParamValues,
    type SampleContact,
} from '@/lib/templates';
import type { CampaignParams, Template } from '@/lib/types';

/** The template's own text, to tell the names apart. */
const bodyOf = (x: Template): string =>
    (x.components as { type?: string; text?: string }[]).find(
        (c) => c.type?.toUpperCase() === 'BODY',
    )?.text ?? '';

/** Pick a template, then fill its values for this customer in a side panel
 * that shows the finished message. Used by the inbox and by tickets. */
export function TemplateComposer({
    phoneNumberId,
    optedOut,
    templates,
    contact,
    contactId,
    pending,
    onSend,
}: {
    /** The number it is sent from (uploads go to its account). */
    phoneNumberId: string;
    optedOut?: boolean;
    templates: Template[];
    contact: SampleContact;
    /** Whom it goes to, for Meta's fee; without one the contact's number. */
    contactId?: string;
    pending: boolean;
    onSend: (
        reply: { name: string; language: string; params: CampaignParams },
        done: () => void,
    ) => void;
}) {
    const t = useT();
    const [chosen, setChosen] = useState('');
    const [open, setOpen] = useState(false);
    const [values, setValues] = useState<ParamValues>(emptyValues);
    const [tried, setTried] = useState(false);
    const template = templates.find((x) => templateKey(x) === chosen);
    const shape = useMemo(
        () => (template ? shapeOf(template) : null),
        [template],
    );
    const attributeKeys = Object.keys(contact.attributes ?? {});

    if (optedOut) {
        return (
            <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{t('inbox.reply.optedOut')}</AlertDescription>
            </Alert>
        );
    }
    if (templates.length === 0) {
        return (
            <p className="text-sm text-muted-foreground">
                {t('inbox.reply.noTemplates')}{' '}
                <Link href="/templates" className="text-primary underline">
                    {t('nav.templates')}
                </Link>
            </p>
        );
    }
    const choose = (key: string) => {
        const next = templates.find((x) => templateKey(x) === key);
        setChosen(key);
        setValues(next ? prefilled(shapeOf(next), contact) : emptyValues());
        setTried(false);
        setOpen(!!next);
    };
    const issues = shape ? issuesOf(values, shape) : [];
    const missing = shape ? missingFields(values, shape, contact) : [];
    const fieldLabel = (f: string) =>
        f.startsWith('attr:')
            ? f.slice(5)
            : t(`params.fields.${f}` as MessageKey);
    return (
        <>
            <div className="flex items-center gap-2">
                <Combobox
                    className="min-w-0 flex-1"
                    aria-label={t('inbox.reply.template')}
                    shortcut="r"
                    value={chosen}
                    onValueChange={choose}
                    placeholder={t('inbox.reply.chooseTemplate')}
                    searchPlaceholder={t('campaigns.wizard.searchTemplates')}
                    emptyText={t('campaigns.wizard.noTemplateMatch')}
                    options={templates.map((x) => ({
                        value: templateKey(x),
                        label: `${x.name} (${x.language})`,
                        hint: bodyOf(x),
                        keywords: `${x.name} ${x.language} ${x.category} ${bodyOf(x)}`,
                    }))}
                />
                {template && (
                    <>
                        <Button
                            variant="outline"
                            onClick={() => setOpen(true)}
                            aria-label={t('inbox.reply.fillIn')}
                        >
                            <PencilLine />
                            <span className="hidden sm:inline">
                                {t('inbox.reply.fillIn')}
                            </span>
                        </Button>
                        <Button
                            size="icon"
                            variant="ghost"
                            aria-label={t('inbox.reply.removeTemplate')}
                            title={t('inbox.reply.removeTemplate')}
                            onClick={() => choose('')}
                        >
                            <X />
                        </Button>
                    </>
                )}
            </div>
            {template && shape && (
                <Sheet open={open} onOpenChange={setOpen}>
                    <SheetContent
                        // The list, the thread and the customer.
                        minPage={960}
                        className="data-[side=right]:w-full data-[side=right]:sm:max-w-3xl"
                    >
                        <SheetHeader className="border-b pr-12">
                            <SheetTitle className="break-all">
                                {template.name}
                            </SheetTitle>
                            <SheetDescription>
                                {t('inbox.reply.templateFor', {
                                    name: contact.name || contact.phone || '—',
                                })}
                            </SheetDescription>
                        </SheetHeader>
                        <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto px-4 md:grid-cols-[minmax(0,1fr)_18rem]">
                            <div className="min-w-0 space-y-4">
                                <TemplateParamsEditor
                                    shape={shape}
                                    value={values}
                                    onChange={setValues}
                                    attributeKeys={attributeKeys}
                                    phoneNumberId={phoneNumberId}
                                    single
                                />
                                {tried && (
                                    <ParamIssues shape={shape} value={values} />
                                )}
                                {missing.length > 0 && (
                                    <Alert data-testid="template-missing">
                                        <AlertCircle />
                                        <AlertDescription>
                                            {t('inbox.reply.missing', {
                                                fields: missing
                                                    .map(fieldLabel)
                                                    .join(', '),
                                            })}
                                        </AlertDescription>
                                    </Alert>
                                )}
                            </div>
                            <WhatsAppPreview
                                className="md:self-start"
                                components={template.components}
                                params={values}
                                contact={contact}
                                mediaSrc={
                                    values.mediaPreview ??
                                    values.media?.link ??
                                    shape.exampleMedia
                                }
                                mediaName={values.media?.filename}
                            />
                        </div>
                        <SheetFooter className="flex-row flex-wrap items-center justify-end border-t">
                            <TemplateFee
                                className="mr-auto min-w-48 flex-1"
                                query={
                                    open && (contactId || contact.phone)
                                        ? {
                                              name: template.name,
                                              language: template.language,
                                              phoneNumberId,
                                              ...(contactId
                                                  ? { contactId }
                                                  : { to: contact.phone! }),
                                          }
                                        : null
                                }
                            />
                            <Button
                                variant="ghost"
                                onClick={() => setOpen(false)}
                            >
                                {t('common.cancel')}
                            </Button>
                            <Button
                                disabled={pending}
                                onClick={() => {
                                    setTried(true);
                                    if (issues.length > 0 || missing.length > 0)
                                        return;
                                    onSend(
                                        {
                                            name: template.name,
                                            language: template.language,
                                            params: paramsFromValues(
                                                values,
                                                shape,
                                            ),
                                        },
                                        () => {
                                            choose('');
                                            // Once the panel is gone.
                                            setTimeout(goToReply, 50);
                                        },
                                    );
                                }}
                            >
                                {pending ? <Spinner /> : <Send />}{' '}
                                {t('inbox.reply.sendTemplate')}
                            </Button>
                        </SheetFooter>
                    </SheetContent>
                </Sheet>
            )}
        </>
    );
}
