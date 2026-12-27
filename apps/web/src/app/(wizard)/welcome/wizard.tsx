'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import {
    ArrowLeft,
    ArrowRight,
    Factory,
    KeyRound,
    Loader2,
    Check,
    Copy,
    Mail,
    MessageCircle,
    Plus,
    Sparkles,
    Trash2,
    Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { BrandMark } from '@/components/brand';
import { carryToast } from '@/components/carried-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { notify } from '@/components/notify';
import { useLocale, useT } from '@/i18n/client';
import { roleSummary } from '@/i18n/roles';
import type {
    RoleKey,
    Schemas,
    SetupStep,
    Settings,
    SmtpSettings,
    TechProvider,
    WhatsAppAccount,
} from '@/lib/types';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { SectorGuidePanel, SectorPicker } from '@/components/sector-guide';
import {
    defaultSelection,
    isIndustry,
    sectorGuide,
    type Industry,
} from '@/lib/sector-guide';
import {
    startIndex,
    whatsappMethods,
    wizardSteps,
    type WizardStep,
} from '@/lib/wizard-steps';
import {
    createSuggestionsAction,
    type Selection,
} from '../../(panel)/recommendations/actions';
import { TechProviderCard } from '../../(panel)/settings/meta/tech-provider';
import { cn } from '@/lib/utils';
import {
    completeSetupStepAction,
    saveSettingsAction,
} from '../../(panel)/settings/actions';
import { SmtpForm } from '../../(panel)/settings/email/smtp-form';
import { Row } from '../../(panel)/settings/section';
import {
    connectAccountAction,
    inviteTeamAction,
    type SentInvitation,
} from './actions';
import { SystemUserGuide } from '../../(panel)/settings/phone-numbers/token-health';

/** The wizard's backdrop, drawn with the panel's colours (light and dark). */
const BACKDROP = [
    'radial-gradient(60% 50% at 15% 20%, color-mix(in oklch, var(--primary) 55%, transparent), transparent 70%)',
    'radial-gradient(50% 45% at 85% 25%, color-mix(in oklch, var(--chart-2) 45%, transparent), transparent 70%)',
    'radial-gradient(70% 60% at 60% 100%, color-mix(in oklch, var(--chart-4) 35%, transparent), transparent 70%)',
    'linear-gradient(160deg, color-mix(in oklch, var(--background) 85%, var(--primary)), var(--background))',
].join(',');

const STEP_ICONS: Record<WizardStep, typeof Mail> = {
    whatsapp: MessageCircle,
    industry: Factory,
    email: Mail,
    team: Users,
};

export function Wizard({
    settings: initial,
    smtp,
    accounts: initialAccounts,
    ownerEmail,
    customSmtp = true,
    techProvider = null,
    ownApp = false,
    packs = [],
}: {
    settings: Settings;
    smtp: SmtpSettings | null;
    accounts: WhatsAppAccount[];
    ownerEmail: string;
    /** The plan includes the company's own SMTP server (Enterprise). */
    customSmtp?: boolean;
    /** Set while the platform offers "Connect with Meta" (Tech Provider). */
    techProvider?: TechProvider | null;
    /** The platform allows connecting with the company's own Meta app. */
    ownApp?: boolean;
    /** The Market's ready automations (the sector guide links them). */
    packs?: Schemas['Extension'][];
}) {
    const t = useT();
    const locale = useLocale();
    const [settings, setSettings] = useState(initial);
    const [done, setDone] = useState<SetupStep[]>(initial.setup.steps);
    const steps = wizardSteps({ customSmtp });
    const [index, setIndex] = useState(() =>
        startIndex(steps, initial.setup.steps),
    );
    const [accounts, setAccounts] = useState(initialAccounts);
    // Connected with Meta just now (the list above is from the page load).
    const [connected, setConnected] = useState(false);
    const [busy, start] = useTransition();
    const [direction, setDirection] = useState<1 | -1>(1);
    const step = steps[index]!;
    const hasWhatsApp = accounts.length > 0 || connected;

    // A step that was only passed over gets no tick.
    const ticked = (s: SetupStep) =>
        done.includes(s) &&
        (s !== 'whatsapp' || hasWhatsApp) &&
        (s !== 'industry' || Boolean(settings.industry));

    // A new step takes the focus, so that it is read out and Tab goes on
    // from there; not when the page opens.
    const heading = useRef<HTMLHeadingElement>(null);
    const shown = useRef(index);
    useEffect(() => {
        if (shown.current === index) return;
        shown.current = index;
        heading.current?.focus();
        window.scrollTo({ top: 0 });
    }, [index]);

    const go = (i: number) => {
        setDirection(i > index ? 1 : -1);
        setIndex(i);
    };

    /** Runs save (if any), records the step and moves on, or finishes. */
    const advance = (save?: () => Promise<boolean>) =>
        start(async () => {
            if (save && !(await save())) return;
            const last = index === steps.length - 1;
            const r = await completeSetupStepAction(step, done, last);
            if (!r.ok) {
                toast.error(r.message);
                return;
            }
            if (last) {
                // A full load: the home reads what the setup changed.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- deliberate full load (see above)
                window.location.assign('/');
                return;
            }
            setDone(r.data.setup.steps);
            setSettings(r.data);
            go(index + 1);
        });

    /** The sector, and its ticked templates once there is a number. */
    const saveIndustry = async (industry: Industry, selection: Selection) => {
        const r = await saveSettingsAction(
            { industry, setup_suggestions: selection },
            'common.saved',
        );
        if (!r.ok) {
            toast.error(r.message);
            return false;
        }
        setSettings(r.data);
        if (hasWhatsApp && selection.templates.length > 0) {
            const c = await createSuggestionsAction(
                industry,
                selection,
                locale,
                true,
            );
            if (c.ok && c.data.submitted > 0)
                toast.success(
                    t('guide.submitted', { count: c.data.submitted }),
                );
            if (c.ok && c.data.templates > 0)
                toast.success(
                    t('guide.created', { templates: c.data.templates }),
                );
        }
        return true;
    };

    const nav = {
        busy,
        onBack: index > 0 ? () => go(index - 1) : undefined,
    };

    return (
        <div
            className="relative flex min-h-svh flex-col"
            style={{ background: BACKDROP }}
        >
            <header className="flex items-center justify-between px-6 py-4">
                <div className="flex min-w-0 items-center gap-2.5">
                    <BrandMark className="size-8 shrink-0" />
                    <span className="truncate font-semibold tracking-tight">
                        {settings.organization_name}
                    </span>
                </div>
                <Button asChild variant="ghost" size="sm">
                    <Link href="/">{t('wizard.exit')}</Link>
                </Button>
            </header>

            <main className="flex flex-1 items-start justify-center px-4 pt-2 pb-16 sm:pt-8">
                <section
                    key={index}
                    className={cn(
                        'w-full max-w-2xl animate-in space-y-6 rounded-3xl border bg-card/90 p-6 shadow-xl shadow-black/5 backdrop-blur-xl duration-300 fade-in-0 sm:p-8',
                        direction === 1
                            ? 'slide-in-from-right-4'
                            : 'slide-in-from-left-4',
                    )}
                >
                    <nav
                        aria-label={t('wizard.stepOf', {
                            current: index + 1,
                            total: steps.length,
                        })}
                    >
                        <ol className="flex flex-wrap gap-1">
                            {steps.map((s, i) => {
                                const Icon =
                                    ticked(s) && i !== index
                                        ? Check
                                        : STEP_ICONS[s];
                                return (
                                    <li key={s}>
                                        <button
                                            type="button"
                                            onClick={() => go(i)}
                                            disabled={busy}
                                            aria-current={
                                                i === index ? 'step' : undefined
                                            }
                                            className={cn(
                                                'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent/60',
                                                i === index &&
                                                    'bg-accent font-medium text-accent-foreground',
                                            )}
                                        >
                                            <Icon
                                                aria-hidden
                                                className={cn(
                                                    'size-3.5',
                                                    Icon === Check &&
                                                        'text-success',
                                                )}
                                            />
                                            {t(`wizard.steps.${s}`)}
                                            {Icon === Check && (
                                                <span className="sr-only">
                                                    {t('wizard.stepDone')}
                                                </span>
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                    </nav>
                    <div className="space-y-1.5">
                        <h1
                            ref={heading}
                            tabIndex={-1}
                            className="text-2xl font-semibold tracking-tight outline-none"
                        >
                            {step === 'whatsapp' && hasWhatsApp
                                ? t('wizard.whatsapp.titleConnected')
                                : t(`wizard.${step}.title`)}
                        </h1>
                        {/* Connected: how to connect is history. */}
                        {(step !== 'whatsapp' || !hasWhatsApp) && (
                            <p className="text-sm text-muted-foreground">
                                {step === 'whatsapp' && techProvider
                                    ? t('wizard.whatsapp.bodyMeta')
                                    : step === 'industry' && hasWhatsApp
                                      ? t('wizard.industry.bodyConnected')
                                      : t(`wizard.${step}.body`)}
                            </p>
                        )}
                    </div>

                    {step === 'whatsapp' && (
                        <WhatsAppStep
                            {...nav}
                            accounts={accounts}
                            connected={hasWhatsApp}
                            onConnected={(a) =>
                                a
                                    ? setAccounts((x) => [...x, a])
                                    : setConnected(true)
                            }
                            techProvider={techProvider}
                            ownApp={ownApp}
                            onNext={() => advance()}
                        />
                    )}
                    {step === 'industry' && (
                        <IndustryStep
                            {...nav}
                            settings={settings}
                            packs={packs}
                            hasWhatsApp={hasWhatsApp}
                            onNext={(industry, selection) =>
                                advance(
                                    industry
                                        ? () =>
                                              saveIndustry(industry, selection)
                                        : undefined,
                                )
                            }
                        />
                    )}
                    {step === 'email' && (
                        <>
                            {smtp && (
                                <SmtpForm
                                    smtp={smtp}
                                    readOnly={false}
                                    defaultTestTo={ownerEmail}
                                    bare
                                />
                            )}
                            <StepNav {...nav} onNext={() => advance()} />
                        </>
                    )}
                    {step === 'team' && (
                        <TeamStep {...nav} onNext={() => advance()} />
                    )}
                </section>
            </main>
        </div>
    );
}

function StepNav({
    busy,
    onBack,
    onNext,
    nextLabel,
    skip = false,
}: StepProps & {
    onNext: () => void;
    nextLabel?: string;
    /** Going on leaves the step undone: not the main button. */
    skip?: boolean;
}) {
    const t = useT();
    return (
        <div className="flex items-center gap-2 border-t pt-5">
            {onBack && (
                <Button
                    type="button"
                    variant="ghost"
                    onClick={onBack}
                    disabled={busy}
                >
                    <ArrowLeft /> {t('common.back')}
                </Button>
            )}
            <Button
                type="button"
                variant={skip ? 'ghost' : 'default'}
                className="ml-auto"
                onClick={onNext}
                disabled={busy}
            >
                {busy && <Spinner />}
                {/* Alone in an element: a browser's page translation
                    then follows when the label changes. */}
                <span>
                    {nextLabel ??
                        (skip ? t('wizard.skip') : t('common.continue'))}
                </span>
                <ArrowRight />
            </Button>
        </div>
    );
}

type StepProps = { busy: boolean; onBack?: () => void };

function IndustryStep({
    settings,
    packs,
    hasWhatsApp,
    busy,
    onBack,
    onNext,
}: StepProps & {
    settings: Settings;
    packs: Schemas['Extension'][];
    hasWhatsApp: boolean;
    onNext: (i: Industry | null, s: Selection) => void;
}) {
    const saved = isIndustry(settings.industry) ? settings.industry : null;
    // The ticks as saved with this sector, else all of its templates.
    const startOf = (i: Industry): Selection =>
        i === saved && settings.setup.suggestions.templates.length > 0
            ? settings.setup.suggestions
            : defaultSelection(sectorGuide(i, 'en'));
    const [industry, setIndustry] = useState(saved);
    const [selection, setSelection] = useState<Selection>(() =>
        saved ? startOf(saved) : { templates: [], automations: [] },
    );
    return (
        <>
            <SectorPicker
                value={industry}
                onChange={(i) => {
                    setIndustry(i);
                    setSelection(startOf(i));
                }}
            />
            {industry && (
                <div className="rounded-2xl border bg-muted/20 p-4">
                    <SectorGuidePanel
                        key={industry}
                        industry={industry}
                        packs={packs}
                        initial={startOf(industry)}
                        hasWhatsApp={hasWhatsApp}
                        canCreate
                        onSelectionChange={setSelection}
                        compact
                    />
                </div>
            )}
            <StepNav
                busy={busy}
                onBack={onBack}
                onNext={() => onNext(industry, selection)}
                skip={!industry}
            />
        </>
    );
}

function WhatsAppStep({
    accounts,
    connected,
    onConnected,
    techProvider,
    ownApp,
    busy,
    onBack,
    onNext,
}: StepProps & {
    accounts: WhatsAppAccount[];
    /** There is a number, maybe since a moment ago. */
    connected: boolean;
    /** Without an account: connected with Meta. */
    onConnected: (a?: WhatsAppAccount) => void;
    techProvider: TechProvider | null;
    ownApp: boolean;
    onNext: () => void;
}) {
    const t = useT();
    const methods = whatsappMethods(techProvider !== null, ownApp);
    const [method, setMethod] = useState(methods[0]);
    const running = techProvider?.onboardings.find(
        (o) => o.status === 'running',
    );
    const [connecting, start] = useTransition();
    const [v, setV] = useState({
        name: '',
        waba_id: '',
        app_id: '',
        access_token: '',
        app_secret: '',
    });
    const connect = () =>
        start(async () => {
            const r = await connectAccountAction({
                name: v.name.trim(),
                waba_id: v.waba_id.trim(),
                access_token: v.access_token.trim(),
                app_id: v.app_id.trim(),
                app_secret: v.app_secret.trim(),
            });
            if (notify(r)) {
                onConnected(r.data);
                setV({
                    name: '',
                    waba_id: '',
                    app_id: '',
                    access_token: '',
                    app_secret: '',
                });
            }
        });
    const field = (
        k: keyof typeof v,
        label: string,
        props: React.ComponentProps<typeof Input> = {},
    ) => (
        <Row label={label} htmlFor={`wa-${k}`}>
            <Input
                id={`wa-${k}`}
                value={v[k]}
                autoComplete="off"
                onChange={(e) => setV({ ...v, [k]: e.target.value })}
                {...props}
            />
        </Row>
    );
    return (
        <>
            {accounts.length > 0 && (
                <ul className="space-y-2">
                    {accounts.map((a) => (
                        <li
                            key={a.id}
                            className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm"
                        >
                            <Check className="size-4 text-success" />
                            {t('wizard.whatsapp.connected', { name: a.name })}
                        </li>
                    ))}
                </ul>
            )}
            {methods.length === 0 && accounts.length === 0 && (
                <p
                    className="rounded-xl border bg-muted/20 px-4 py-3 text-sm text-muted-foreground"
                    data-testid="wizard-whatsapp-unavailable"
                >
                    {t('channels.meta.unavailable.body')}
                </p>
            )}
            {methods.length > 1 && (
                <RadioCards
                    value={method}
                    onValueChange={(v) => setMethod(v as typeof method)}
                    className="sm:grid-cols-2"
                    aria-label={t('wizard.steps.whatsapp')}
                >
                    <RadioCard value="tech_provider" data-testid="wizard-tp">
                        <span className="flex items-center gap-2 font-medium">
                            <Sparkles className="size-4" />
                            {t('wizard.whatsappMethod.techProvider')}
                        </span>
                        <span className="mt-1 block text-muted-foreground">
                            {t('wizard.whatsappMethod.techProviderHint')}
                        </span>
                    </RadioCard>
                    <RadioCard value="own_app" data-testid="wizard-own-app">
                        <span className="flex items-center gap-2 font-medium">
                            <KeyRound className="size-4" />
                            {t('wizard.whatsappMethod.ownApp')}
                        </span>
                        <span className="mt-1 block text-muted-foreground">
                            {t('wizard.whatsappMethod.ownAppHint')}
                        </span>
                    </RadioCard>
                </RadioCards>
            )}
            {running && (
                <p className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    {t('wizard.whatsappMethod.inProgress', {
                        name: running.name,
                    })}
                </p>
            )}
            {method === 'tech_provider' && techProvider && (
                <TechProviderCard
                    config={techProvider}
                    accounts={accounts}
                    bare
                    onConnected={() => onConnected()}
                />
            )}
            <div
                className="space-y-4 rounded-2xl border bg-muted/20 p-4"
                hidden={method !== 'own_app'}
            >
                <SystemUserGuide />
                <div className="grid gap-4 sm:grid-cols-2">
                    {field('name', t('wizard.whatsapp.name'), {
                        placeholder: t('wizard.whatsapp.namePlaceholder'),
                    })}
                    {field('waba_id', t('wizard.whatsapp.wabaId'), {
                        inputMode: 'numeric',
                    })}
                    {field('app_id', t('wizard.whatsapp.appId'), {
                        inputMode: 'numeric',
                    })}
                    {field('app_secret', t('wizard.whatsapp.appSecret'), {
                        type: 'password',
                    })}
                </div>
                {field('access_token', t('wizard.whatsapp.accessToken'), {
                    type: 'password',
                })}
                <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                        {t('wizard.whatsapp.later')}
                    </p>
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={connect}
                        disabled={
                            connecting ||
                            !v.name ||
                            !v.waba_id ||
                            !v.app_id ||
                            v.app_secret.length < 8 ||
                            v.access_token.length < 20
                        }
                    >
                        {connecting
                            ? t('wizard.whatsapp.connecting')
                            : t('wizard.whatsapp.connect')}
                    </Button>
                </div>
            </div>
            <StepNav
                busy={busy}
                onBack={onBack}
                onNext={onNext}
                skip={!connected}
            />
        </>
    );
}

const INVITE_ROLES: RoleKey[] = ['admin', 'manager', 'agent'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Invitee = { email: string; role: RoleKey };

function TeamStep({
    busy,
    onBack,
    onNext,
}: StepProps & { onNext: () => void }) {
    const t = useT();
    const [rows, setRows] = useState<Invitee[]>([{ email: '', role: 'agent' }]);
    const [results, setResults] = useState<SentInvitation[]>([]);
    const [checked, setChecked] = useState(false);
    const [sending, start] = useTransition();
    const filled = rows.filter((r) => r.email.trim() !== '');
    const wrong = (r: Invitee) =>
        r.email.trim() !== '' && !EMAIL.test(r.email.trim());
    const set = (i: number, patch: Partial<Invitee>) =>
        setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

    /** Sends what is filled in, then goes on when nothing is left to see. */
    const next = () => {
        if (filled.length === 0) return onNext();
        setChecked(true);
        if (filled.some(wrong)) return;
        start(async () => {
            const r = await inviteTeamAction(
                filled.map((x) => ({ email: x.email.trim(), role: x.role })),
            );
            if (!r.ok) {
                toast.error(r.message);
                return;
            }
            const sent = r.data.filter((x) => x.ok);
            // The addresses, so that a typing mistake is noticed.
            const invited = t('wizard.team.invited', { count: sent.length });
            const description = sent.map((x) => x.email).join(', ');
            if (r.data.every((x) => x.ok && x.emailSent)) {
                // Finishing loads the home anew, and a toast ends with its page.
                carryToast(invited, description);
                return onNext();
            }
            if (sent.length) toast.success(invited, { description });
            // Links to pass on, or addresses to put right.
            setResults(r.data);
            const failed = filled.filter((row) =>
                r.data.some((x) => !x.ok && x.email === row.email.trim()),
            );
            setRows(failed.length ? failed : [{ email: '', role: 'agent' }]);
        });
    };
    const links = results.filter((r) => r.ok && !r.emailSent && r.acceptUrl);
    const failed = results.filter((r) => !r.ok);

    return (
        <>
            <div className="space-y-3">
                {rows.map((row, i) => (
                    <div key={i} className="space-y-1.5">
                        <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                            <Input
                                type="email"
                                aria-label={t('wizard.team.email')}
                                placeholder={t('wizard.team.email')}
                                className="basis-full sm:basis-auto"
                                value={row.email}
                                aria-invalid={checked && wrong(row)}
                                aria-describedby={
                                    checked && wrong(row)
                                        ? `invite-error-${i}`
                                        : undefined
                                }
                                onChange={(e) =>
                                    set(i, { email: e.target.value })
                                }
                            />
                            <Select
                                value={row.role}
                                onValueChange={(role) =>
                                    set(i, { role: role as RoleKey })
                                }
                            >
                                <SelectTrigger
                                    className="flex-1 sm:w-40 sm:flex-none"
                                    aria-label={t('wizard.team.role')}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {INVITE_ROLES.map((r) => (
                                        <SelectItem key={r} value={r}>
                                            {t(`settings.security.roles.${r}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {rows.length > 1 && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label={t('common.remove')}
                                    onClick={() =>
                                        setRows(rows.filter((_, j) => j !== i))
                                    }
                                >
                                    <Trash2 />
                                </Button>
                            )}
                        </div>
                        {checked && wrong(row) && (
                            <p
                                id={`invite-error-${i}`}
                                role="alert"
                                className="text-xs text-destructive"
                            >
                                {t('auth.validation.email')}
                            </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                            {roleSummary(t, row.role)}
                        </p>
                    </div>
                ))}
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                        setRows([...rows, { email: '', role: 'agent' }])
                    }
                >
                    <Plus /> {t('wizard.team.addAnother')}
                </Button>
            </div>
            {failed.length > 0 && (
                <ul className="space-y-1 text-sm text-destructive" role="alert">
                    {failed.map((r) => (
                        <li key={r.email} className="break-words">
                            {r.email}: {r.message}
                        </li>
                    ))}
                </ul>
            )}
            {links.length > 0 && (
                <div className="space-y-2" role="status">
                    <p className="text-sm text-muted-foreground">
                        {t('wizard.team.linkHint')}
                    </p>
                    <ul className="space-y-2">
                        {links.map((r) => (
                            <li
                                key={r.email}
                                className="flex flex-wrap items-center gap-2 rounded-xl border px-4 py-3 text-sm"
                            >
                                <span className="min-w-0 flex-1 truncate">
                                    {r.email}
                                </span>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                        navigator.clipboard
                                            .writeText(r.acceptUrl!)
                                            .then(() =>
                                                toast.success(
                                                    t('common.copied'),
                                                ),
                                            )
                                    }
                                >
                                    <Copy /> {t('wizard.team.copyLink')}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <StepNav
                busy={busy || sending}
                onBack={onBack}
                onNext={next}
                nextLabel={
                    filled.length > 0
                        ? t('wizard.team.inviteAndFinish')
                        : t('wizard.finish')
                }
            />
        </>
    );
}
