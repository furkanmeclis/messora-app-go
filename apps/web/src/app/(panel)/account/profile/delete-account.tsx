'use client';

import { useState, useTransition } from 'react';
import { AlertCircle, CheckCircle2, Trash2 } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Field,
    FieldDescription,
    FieldGroup,
    FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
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
import type { MessageKey } from '@/i18n/translate';
import {
    choiceOf,
    choicesReady,
    deletedWorkspaces,
    initialChoices,
    recentlyCancelled,
    requestChoices,
    type AccountDeletionAction,
    type Choice,
    type Choices,
} from '@/lib/account-deletion';
import type { Schemas } from '@/lib/types';
import { requestAccountDeletionAction } from './delete-actions';

type Overview = Schemas['AccountDeletionOverview'];

/** The profile page's "Delete account" section. */
export function DeleteAccountSection({ overview }: { overview: Overview }) {
    const t = useT();
    const fmt = useFormatDateTime();
    const [open, setOpen] = useState(false);
    const days = overview.grace_days;
    const d = overview.deletion;
    return (
        <section
            className="space-y-4 rounded-2xl border border-destructive/30 bg-card p-5 shadow-xs"
            data-testid="account-deletion"
        >
            <div className="space-y-1">
                <h2 className="text-base font-semibold">
                    {t('account.deletion.title')}
                </h2>
                <p className="text-sm text-muted-foreground">
                    {t('account.deletion.intro', { days })}
                </p>
            </div>
            {recentlyCancelled(d) && d?.cancelled_at && (
                <Alert data-testid="account-deletion-cancelled">
                    <CheckCircle2 />
                    <AlertDescription>
                        {t('account.deletion.cancelled', {
                            date: fmt(d.cancelled_at),
                        })}
                    </AlertDescription>
                </Alert>
            )}
            <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
                <li>{t('account.deletion.whatSessions')}</li>
                <li>{t('account.deletion.whatErase', { days })}</li>
                <li>{t('account.deletion.whatWorkspaces')}</li>
                <li>
                    {t('account.deletion.whatKept', {
                        backupDays: overview.backup_retention_days,
                    })}
                </li>
            </ul>
            {overview.allowed ? (
                <Button
                    variant="destructive"
                    onClick={() => setOpen(true)}
                    data-testid="account-deletion-open"
                >
                    <Trash2 />
                    {t('account.deletion.button')}
                </Button>
            ) : (
                <Alert>
                    <AlertCircle />
                    <AlertDescription>
                        {t('account.deletion.notAllowed')}
                    </AlertDescription>
                </Alert>
            )}
            {open && (
                <DeleteAccountDialog
                    overview={overview}
                    onClose={() => setOpen(false)}
                />
            )}
        </section>
    );
}

function DeleteAccountDialog({
    overview,
    onClose,
}: {
    overview: Overview;
    onClose: () => void;
}) {
    const t = useT();
    const options = overview.workspaces;
    const [choices, setChoices] = useState<Choices>(() =>
        initialChoices(options),
    );
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [reason, setReason] = useState('');
    const [confirmed, setConfirmed] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [pending, start] = useTransition();
    const days = overview.grace_days;
    const deleted = deletedWorkspaces(options, choices);
    const ready =
        confirmed &&
        password !== '' &&
        (!overview.requires_code || code.trim() !== '') &&
        choicesReady(options, choices);

    const choose = (o: (typeof options)[number], patch: Partial<Choice>) =>
        setChoices((c) => ({
            ...c,
            [o.tenant.id]: { ...choiceOf(c, o), ...patch },
        }));

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!ready) return;
        setError(null);
        start(async () => {
            const r = await requestAccountDeletionAction({
                password,
                ...(overview.requires_code ? { code: code.trim() } : {}),
                confirm: true,
                ...(reason.trim() ? { reason: reason.trim() } : {}),
                workspaces: requestChoices(options, choices),
            });
            // On success the action redirects to the sign-in page.
            if (r && !r.ok) {
                setPassword('');
                setCode('');
                setError(
                    r.code === 'INVALID_CREDENTIALS'
                        ? t('account.deletion.wrongPassword')
                        : r.message,
                );
            }
        });
    };

    return (
        <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>
                        {t('account.deletion.dialogTitle')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('account.deletion.dialogDescription', { days })}
                    </DialogDescription>
                </DialogHeader>
                <form
                    onSubmit={submit}
                    className="grid gap-4"
                    data-testid="account-deletion-form"
                >
                    <FieldGroup>
                        {options.length > 0 && (
                            <Field>
                                <FieldLabel>
                                    {t('account.deletion.workspaces')}
                                </FieldLabel>
                                <FieldDescription>
                                    {t('account.deletion.workspacesHint')}
                                </FieldDescription>
                                <div className="grid gap-3">
                                    {options.map((o) => {
                                        const c = choiceOf(choices, o);
                                        return (
                                            <div
                                                key={o.tenant.id}
                                                className="grid gap-2 rounded-lg border p-3"
                                                data-testid={`account-deletion-workspace-${o.tenant.slug}`}
                                            >
                                                <div className="text-sm font-medium">
                                                    {o.tenant.name}
                                                </div>
                                                {o.sole_owner ? (
                                                    <RadioCards
                                                        value={c.action}
                                                        onValueChange={(v) =>
                                                            choose(o, {
                                                                action: v as AccountDeletionAction,
                                                            })
                                                        }
                                                    >
                                                        {o.actions.map((a) => (
                                                            <RadioCard
                                                                key={a}
                                                                value={a}
                                                                data-testid={`account-deletion-${o.tenant.slug}-${a}`}
                                                            >
                                                                <span className="block font-medium">
                                                                    {t(
                                                                        `account.deletion.actions.${a}` as MessageKey,
                                                                    )}
                                                                </span>
                                                                <span className="block text-muted-foreground">
                                                                    {t(
                                                                        `account.deletion.actionHints.${a}` as MessageKey,
                                                                    )}
                                                                </span>
                                                            </RadioCard>
                                                        ))}
                                                    </RadioCards>
                                                ) : (
                                                    <p className="text-sm text-muted-foreground">
                                                        {t(
                                                            'account.deletion.actionHints.leave',
                                                        )}
                                                    </p>
                                                )}
                                                {c.action === 'transfer' && (
                                                    <Select
                                                        value={c.newOwnerId}
                                                        onValueChange={(v) =>
                                                            choose(o, {
                                                                newOwnerId: v,
                                                            })
                                                        }
                                                    >
                                                        <SelectTrigger
                                                            className="w-full"
                                                            aria-label={t(
                                                                'account.deletion.newOwner',
                                                            )}
                                                        >
                                                            <SelectValue
                                                                placeholder={t(
                                                                    'account.deletion.newOwner',
                                                                )}
                                                            />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {o.candidates.map(
                                                                (p) => (
                                                                    <SelectItem
                                                                        key={
                                                                            p.id
                                                                        }
                                                                        value={
                                                                            p.id
                                                                        }
                                                                    >
                                                                        {p.name}{' '}
                                                                        ·{' '}
                                                                        {
                                                                            p.email
                                                                        }
                                                                    </SelectItem>
                                                                ),
                                                            )}
                                                        </SelectContent>
                                                    </Select>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </Field>
                        )}
                        <Field>
                            <FieldLabel htmlFor="ad-password">
                                {t('account.deletion.password')}
                            </FieldLabel>
                            <Input
                                id="ad-password"
                                type="password"
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </Field>
                        {overview.requires_code && (
                            <Field>
                                <FieldLabel htmlFor="ad-code">
                                    {t('account.deletion.code')}
                                </FieldLabel>
                                <Input
                                    id="ad-code"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    maxLength={20}
                                    value={code}
                                    onChange={(e) => setCode(e.target.value)}
                                    required
                                />
                                <FieldDescription>
                                    {t('account.deletion.codeHint')}
                                </FieldDescription>
                            </Field>
                        )}
                        <Field>
                            <FieldLabel htmlFor="ad-reason">
                                {t('account.deletion.reason')}
                            </FieldLabel>
                            <Textarea
                                id="ad-reason"
                                maxLength={1000}
                                rows={2}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                            />
                        </Field>
                        <label className="flex items-start gap-2 rounded-md border border-destructive/30 p-3 text-sm">
                            <Checkbox
                                className="mt-0.5"
                                checked={confirmed}
                                onCheckedChange={(v) =>
                                    setConfirmed(v === true)
                                }
                                data-testid="account-deletion-confirm"
                            />
                            <span>
                                {deleted.length > 0
                                    ? t(
                                          'account.deletion.confirmWithWorkspaces',
                                          {
                                              days,
                                              workspaces: deleted.join(', '),
                                          },
                                      )
                                    : t('account.deletion.confirm', { days })}
                            </span>
                        </label>
                    </FieldGroup>
                    {error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            disabled={pending}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            variant="destructive"
                            disabled={!ready || pending}
                            data-testid="account-deletion-submit"
                        >
                            {pending && <Spinner />}
                            {t('account.deletion.submit')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
