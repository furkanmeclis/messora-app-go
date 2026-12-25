'use client';

import { useEffect, useEffectEvent, useState, useTransition } from 'react';
import { FlaskConical, Send } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { newIdempotencyKey, notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { deliveryOf } from '../automations/[id]/runs/run-view';
import { undeliveredReason } from '../automations/[id]/runs/runs-client';
import { TemplateFee } from '../templates/template-fee';
import {
    campaignTestsAction,
    type CampaignTests,
    sendCampaignTestAction,
} from './actions';

type TestInput = Omit<Schemas['CampaignTestRequest'], 'to' | 'campaign_id'>;

/** How often the list looks for news of a message on its way. */
const POLL_MS = 3000;
const MAX_POLLS = 20;

/**
 * "Send me a test": the campaign's own message, filled from a sample
 * recipient, to a number of the member's choice. It is no part of the
 * campaign's results.
 */
export function CampaignTest({
    campaignId,
    input,
    stored = false,
    sender,
}: {
    /** null: not saved yet. */
    campaignId: string | null;
    /** The message as it stands; null when it is not complete. */
    input: () => TestInput | null;
    /** The message is the stored campaign's (nothing to pass on). */
    stored?: boolean;
    /** The sending number; the default one when omitted. */
    sender?: string;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [to, setTo] = useState<string | null>(null);
    const [list, setList] = useState<CampaignTests | null>(null);
    const [error, setError] = useState('');
    const [idem, setIdem] = useState(newIdempotencyKey);
    const [polls, setPolls] = useState(0);
    const [pending, start] = useTransition();
    // The number of the member's last test until another one is typed.
    const phone = to ?? list?.last_to ?? '';

    const load = async () => {
        const r = await campaignTestsAction(campaignId);
        if (r.ok) setList(r.data);
    };
    const poll = useEffectEvent(() => void load());
    const moving =
        open &&
        polls < MAX_POLLS &&
        !!list?.tests.some((x) => deliveryOf(x.status) === 'onTheWay');
    useEffect(() => {
        if (!moving) return;
        const timer = setTimeout(() => {
            setPolls((n) => n + 1);
            poll();
        }, POLL_MS);
        return () => clearTimeout(timer);
    }, [moving, polls]);

    const message = open ? input() : null;
    const send = () =>
        start(async () => {
            const m = input();
            if (!m) return;
            setError('');
            const r = await sendCampaignTestAction(
                {
                    to: phone.trim(),
                    ...(stored ? {} : m),
                    ...(campaignId ? { campaign_id: campaignId } : {}),
                },
                idem,
            );
            setIdem(newIdempotencyKey());
            if (!r.ok) {
                const fields = Object.values(r.fieldErrors ?? {});
                setError(fields.length > 0 ? fields.join(' ') : r.message);
                if (r.upgrade) notify(r);
                return;
            }
            notify(r);
            setPolls(0);
            setTo(r.data.to);
            await load();
        });

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                setError('');
                setPolls(0);
                if (o) void load();
            }}
        >
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    className="w-full sm:w-auto"
                    data-testid="campaign-test"
                >
                    <FlaskConical /> {t('campaigns.test.button')}
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{t('campaigns.test.title')}</DialogTitle>
                    <DialogDescription>
                        {t('campaigns.test.description')}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="min-w-0 space-y-4"
                    onSubmit={(e) => {
                        // The dialog may stand inside another form.
                        e.preventDefault();
                        e.stopPropagation();
                        send();
                    }}
                >
                    <Field data-invalid={error ? true : undefined}>
                        <FieldLabel htmlFor="campaign-test-to">
                            {t('campaigns.test.to')}
                        </FieldLabel>
                        <Input
                            id="campaign-test-to"
                            type="tel"
                            autoComplete="tel"
                            required
                            maxLength={32}
                            value={phone}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={
                                error
                                    ? 'campaign-test-error'
                                    : 'campaign-test-hint'
                            }
                            onChange={(e) => {
                                setTo(e.target.value);
                                setError('');
                            }}
                        />
                        {error ? (
                            <p
                                id="campaign-test-error"
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {error}
                            </p>
                        ) : (
                            <FieldDescription id="campaign-test-hint">
                                {t('campaigns.test.toHint')}
                            </FieldDescription>
                        )}
                    </Field>
                    <TemplateFee
                        query={
                            message?.template_name &&
                            message.template_language &&
                            phone.replace(/\D/g, '').length >= 7
                                ? {
                                      name: message.template_name,
                                      language: message.template_language,
                                      phoneNumberId: sender,
                                      to: phone.trim(),
                                  }
                                : null
                        }
                    />
                    <Button type="submit" disabled={pending || !message}>
                        {pending ? <Spinner /> : <Send />}{' '}
                        {t('campaigns.test.send')}
                    </Button>
                </form>
                {list && list.tests.length > 0 && <Tests list={list.tests} />}
            </DialogContent>
        </Dialog>
    );
}

function Tests({ list }: { list: Schemas['CampaignTest'][] }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    return (
        <section
            className="min-w-0 space-y-2"
            aria-labelledby="campaign-tests-title"
        >
            <h3 id="campaign-tests-title" className="text-sm font-medium">
                {t('campaigns.test.list')}
            </h3>
            <ul
                className="max-h-56 divide-y overflow-y-auto rounded-lg border text-sm"
                data-testid="campaign-tests"
            >
                {list.map((x) => {
                    const state = deliveryOf(x.status);
                    return (
                        <li
                            key={x.message_id}
                            className="space-y-0.5 px-3 py-2"
                            data-status={x.status}
                        >
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="secondary">
                                    {t('campaigns.test.badge')}
                                </Badge>
                                <span className="tabular-nums">{x.to}</span>
                                <span
                                    className={
                                        state === 'undelivered'
                                            ? 'text-destructive'
                                            : 'text-muted-foreground'
                                    }
                                >
                                    {t(`automations.runs.delivery.${state}`)}
                                </span>
                                <span className="ml-auto text-xs text-muted-foreground">
                                    {formatDateTime(x.created_at)}
                                </span>
                            </div>
                            {x.sample_name && (
                                <p className="text-xs text-muted-foreground">
                                    {t('campaigns.test.sample', {
                                        name: x.sample_name,
                                    })}
                                </p>
                            )}
                            {state === 'undelivered' && (
                                <p className="text-xs wrap-anywhere text-destructive">
                                    {undeliveredReason(x, t)}
                                </p>
                            )}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
