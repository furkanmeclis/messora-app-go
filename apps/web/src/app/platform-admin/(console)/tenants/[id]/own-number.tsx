'use client';

import { useId, useState, useTransition } from 'react';
import { CheckCircle2, CircleAlert, Copy, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { MetaExplanation } from '@/components/meta-explanation';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { MetaErrorExplanation, Schemas } from '@/lib/types';
import {
    connectOwnNumberAction,
    ownAccountsAction,
} from '../../../tech-provider-actions';

type Account = Schemas['PlatformOwnWhatsAppAccount'];
type PhoneNumber = Schemas['PlatformOwnPhoneNumber'];
type Onboarding = Schemas['TechProviderOnboarding'];

interface Problem {
    text: string;
    explanation?: MetaErrorExplanation;
}

/** Shows what went wrong when the dialog is taller than the screen. */
const reveal = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'end' });

/**
 * Connects a number of Messora's own business portfolio to the company:
 * Meta's popup refuses those, so the platform's system user token is used.
 */
export function ConnectOwnNumber({ tenantId }: { tenantId: string }) {
    const t = useT();
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button
                size="sm"
                variant="outline"
                onClick={() => setOpen(true)}
                data-testid="own-number-open"
            >
                <Plus /> {t('company.whatsapp.own.action')}
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                {open && (
                    <OwnNumberDialog
                        tenantId={tenantId}
                        onClose={() => setOpen(false)}
                    />
                )}
            </Dialog>
        </>
    );
}

function OwnNumberDialog({
    tenantId,
    onClose,
}: {
    tenantId: string;
    onClose: () => void;
}) {
    const t = useT();
    const id = useId();
    const [accounts, setAccounts] = useState<Account[] | null>(null);
    const [incomplete, setIncomplete] = useState(false);
    // Messora's business is not in the settings: Meta cannot list its accounts.
    const [noBusiness, setNoBusiness] = useState(false);
    const [problem, setProblem] = useState<Problem | null>(null);
    const [manual, setManual] = useState('');
    const [choice, setChoice] = useState(''); // waba:phone
    const [confirmed, setConfirmed] = useState(false);
    // Messora's answer that this number needs a confirmation after all.
    const [mustConfirm, setMustConfirm] = useState(false);
    const [pin, setPin] = useState('');
    const [result, setResult] = useState<Onboarding | null>(null);
    const [loading, load] = useTransition();
    const [connecting, connect] = useTransition();

    const read = (wabaId?: string) =>
        load(async () => {
            setProblem(null);
            const r = await ownAccountsAction(wabaId);
            if (!r.ok) {
                setProblem({ text: r.message, explanation: r.explanation });
                return;
            }
            const got = r.data.accounts;
            if (!wabaId) {
                setAccounts(got);
                setIncomplete(r.data.incomplete);
                setNoBusiness(r.data.business_missing);
                return;
            }
            setAccounts((old) => [
                ...got,
                ...(old ?? []).filter((a) => a.waba_id !== wabaId),
            ]);
        });
    // Read once, when the dialog opens.
    const [started, setStarted] = useState(false);
    if (!started) {
        setStarted(true);
        queueMicrotask(() => read());
    }

    const [waba, phone] = choice.split(':');
    const number = accounts
        ?.find((a) => a.waba_id === waba)
        ?.phone_numbers.find((n) => n.id === phone);
    const needsConfirm =
        number !== undefined && (number.takeover !== 'none' || mustConfirm);
    const failed = result?.status === 'failed';
    const needsPin = failed && result.error_code === 'register_failed';
    const done = result?.status === 'completed';
    const pinOk = pin === '' || /^[0-9]{6}$/.test(pin);

    const choose = (v: string) => {
        setChoice(v);
        setConfirmed(false);
        setMustConfirm(false);
        setPin('');
        setResult(null);
        setProblem(null);
    };

    const submit = () => {
        if (!waba || !phone) return;
        connect(async () => {
            setProblem(null);
            const r = await connectOwnNumberAction(tenantId, {
                waba_id: waba,
                phone_number_id: phone,
                pin: pin || undefined,
                confirm_takeover: confirmed || undefined,
            });
            if (r.ok) {
                setResult(r.data);
                return;
            }
            if (r.code === 'TAKEOVER_CONFIRMATION_REQUIRED')
                setMustConfirm(true);
            setProblem({ text: r.message, explanation: r.explanation });
        });
    };

    return (
        <DialogContent
            className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"
            data-testid="own-number-dialog"
        >
            <DialogHeader>
                <DialogTitle>{t('company.whatsapp.own.title')}</DialogTitle>
                <DialogDescription>
                    {t('company.whatsapp.own.description')}
                </DialogDescription>
            </DialogHeader>

            {done ? (
                <Alert role="status" data-testid="own-number-done">
                    <CheckCircle2 className="text-success" />
                    <AlertTitle>
                        {t('company.whatsapp.own.done')}
                        {number && ` · ${number.display_phone_number}`}
                    </AlertTitle>
                    {result.pin && (
                        <AlertDescription className="space-y-2">
                            <p>{t('company.whatsapp.own.donePin')}</p>
                            <Pin pin={result.pin} />
                        </AlertDescription>
                    )}
                </Alert>
            ) : (
                <div className="grid gap-4 text-sm">
                    {accounts === null && loading && (
                        <p
                            role="status"
                            className="flex items-center gap-2 text-muted-foreground"
                        >
                            <Spinner /> {t('company.whatsapp.own.loading')}
                        </p>
                    )}
                    {accounts?.length === 0 && (
                        <Alert data-testid="own-number-empty">
                            <CircleAlert />
                            <AlertTitle>
                                {t(
                                    noBusiness
                                        ? 'company.whatsapp.own.noBusiness'
                                        : 'company.whatsapp.own.empty',
                                )}
                            </AlertTitle>
                            <AlertDescription>
                                {t(
                                    noBusiness
                                        ? 'company.whatsapp.own.noBusinessHint'
                                        : 'company.whatsapp.own.emptyHint',
                                )}
                            </AlertDescription>
                        </Alert>
                    )}
                    {accounts !== null && accounts.length > 0 && (
                        <RadioCards
                            value={choice}
                            onValueChange={choose}
                            disabled={connecting}
                            aria-label={t('company.whatsapp.own.choose')}
                            className="gap-4"
                        >
                            {accounts.map((a) => (
                                <AccountNumbers
                                    key={a.waba_id}
                                    account={a}
                                    tenantId={tenantId}
                                />
                            ))}
                        </RadioCards>
                    )}
                    {incomplete && (
                        <p className="text-muted-foreground">
                            {t('company.whatsapp.own.incomplete')}
                        </p>
                    )}

                    <form
                        className="grid gap-1.5"
                        onSubmit={(e) => {
                            e.preventDefault();
                            read(manual);
                        }}
                    >
                        <Label htmlFor={`${id}-waba`}>
                            {t('company.whatsapp.own.manual')}
                        </Label>
                        <div className="flex gap-2">
                            <Input
                                id={`${id}-waba`}
                                inputMode="numeric"
                                autoComplete="off"
                                maxLength={32}
                                value={manual}
                                onChange={(e) =>
                                    setManual(e.target.value.replace(/\D/g, ''))
                                }
                            />
                            <Button
                                type="submit"
                                variant="outline"
                                disabled={!manual || loading || connecting}
                            >
                                {loading && <Spinner />}
                                {t('company.whatsapp.own.find')}
                            </Button>
                        </div>
                    </form>

                    {number && (
                        <p className="text-muted-foreground">
                            {t('company.whatsapp.own.whole')}
                        </p>
                    )}
                    {needsConfirm && (
                        <div
                            className="grid gap-3 rounded-lg bg-warning/10 p-3 ring-1 ring-warning/40"
                            data-testid="own-number-takeover"
                        >
                            <p>
                                {number.takeover === 'connected_elsewhere'
                                    ? t('company.whatsapp.own.warnOutside')
                                    : t('company.whatsapp.own.warnInApp')}
                            </p>
                            <div className="flex items-start gap-2">
                                <Checkbox
                                    id={`${id}-confirm`}
                                    checked={confirmed}
                                    onCheckedChange={(v) =>
                                        setConfirmed(v === true)
                                    }
                                    className="mt-0.5"
                                />
                                <Label
                                    htmlFor={`${id}-confirm`}
                                    className="leading-snug"
                                >
                                    {t('company.whatsapp.own.confirm')}
                                </Label>
                            </div>
                        </div>
                    )}

                    {(problem || failed) && (
                        <div ref={reveal} className="grid gap-4">
                            <Alert
                                variant="destructive"
                                data-testid="own-number-problem"
                                data-code={result?.error_code ?? ''}
                            >
                                <CircleAlert />
                                <AlertTitle>
                                    {t('company.whatsapp.own.failed')}
                                </AlertTitle>
                                <AlertDescription>
                                    {problem ? (
                                        problem.explanation ? (
                                            <MetaExplanation
                                                explanation={
                                                    problem.explanation
                                                }
                                            />
                                        ) : (
                                            <p>{problem.text}</p>
                                        )
                                    ) : result?.explanation ? (
                                        <MetaExplanation
                                            explanation={result.explanation}
                                        />
                                    ) : (
                                        <p>{result?.error_message}</p>
                                    )}
                                </AlertDescription>
                            </Alert>
                            {needsPin && (
                                <div className="grid max-w-64 gap-1.5">
                                    <Label htmlFor={`${id}-pin`}>
                                        {t('company.whatsapp.own.pin')}
                                    </Label>
                                    <Input
                                        id={`${id}-pin`}
                                        inputMode="numeric"
                                        autoComplete="off"
                                        maxLength={6}
                                        value={pin}
                                        onChange={(e) =>
                                            setPin(
                                                e.target.value.replace(
                                                    /\D/g,
                                                    '',
                                                ),
                                            )
                                        }
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            <DialogFooter>
                <Button variant="outline" onClick={onClose}>
                    {t('common.close')}
                </Button>
                {!done &&
                    (accounts === null && !loading ? (
                        <Button onClick={() => read()}>
                            {t('common.retry')}
                        </Button>
                    ) : (
                        <Button
                            onClick={submit}
                            disabled={
                                !number ||
                                connecting ||
                                !pinOk ||
                                (needsConfirm && !confirmed)
                            }
                            data-testid="own-number-connect"
                        >
                            {connecting && <Spinner />}
                            {failed
                                ? t('common.retry')
                                : t('company.whatsapp.own.connect')}
                        </Button>
                    ))}
            </DialogFooter>
        </DialogContent>
    );
}

function Pin({ pin }: { pin: string }) {
    const t = useT();
    return (
        <span className="flex items-center gap-2">
            <code className="font-mono text-base tracking-widest">{pin}</code>
            <Button
                size="icon-sm"
                variant="ghost"
                aria-label={t('common.copy')}
                title={t('common.copy')}
                onClick={() =>
                    navigator.clipboard
                        .writeText(pin)
                        .then(() => toast.success(t('common.copied')))
                }
            >
                <Copy />
            </Button>
        </span>
    );
}

function AccountNumbers({
    account: a,
    tenantId,
}: {
    account: Account;
    tenantId: string;
}) {
    const t = useT();
    // A company has the whole account, so no other can get a number of it.
    const other =
        a.workspace && a.workspace.id !== tenantId ? a.workspace : null;
    return (
        <div className="grid gap-2" data-testid="own-number-account">
            <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium">{a.name || a.waba_id}</span>
                <span className="font-mono text-xs text-muted-foreground">
                    {a.waba_id}
                </span>
            </p>
            {a.error && <p className="text-destructive">{a.error}</p>}
            {!a.error && a.phone_numbers.length === 0 && (
                <p className="text-muted-foreground">
                    {t('company.whatsapp.own.noNumbers')}
                </p>
            )}
            {a.phone_numbers.map((n) => {
                const owner =
                    other ??
                    (n.workspace && n.workspace.id !== tenantId
                        ? n.workspace
                        : null);
                // Connected here and registered: nothing left to do.
                const here = !owner && n.connected && n.status === 'CONNECTED';
                return (
                    <RadioCard
                        key={n.id}
                        value={`${a.waba_id}:${n.id}`}
                        disabled={owner !== null || here}
                    >
                        <span className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">
                                {n.display_phone_number || n.id}
                            </span>
                            <span className="text-muted-foreground">
                                {n.verified_name}
                            </span>
                            <NumberBadge
                                number={n}
                                owner={owner?.name}
                                here={here}
                            />
                        </span>
                    </RadioCard>
                );
            })}
        </div>
    );
}

function NumberBadge({
    number: n,
    owner,
    here,
}: {
    number: PhoneNumber;
    owner?: string;
    here: boolean;
}) {
    const t = useT();
    if (owner)
        return (
            <Badge variant="outline">
                {t('company.whatsapp.own.elsewhere', { name: owner })}
            </Badge>
        );
    if (here)
        return (
            <Badge variant="secondary">
                {t('company.whatsapp.own.connected')}
            </Badge>
        );
    if (n.takeover === 'in_app')
        return (
            <Badge variant="outline">{t('company.whatsapp.own.inApp')}</Badge>
        );
    if (n.takeover === 'connected_elsewhere')
        return (
            <Badge variant="outline">{t('company.whatsapp.own.outside')}</Badge>
        );
    return null;
}
