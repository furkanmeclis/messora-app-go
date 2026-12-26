'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import {
    CheckCircle2,
    ChevronRight,
    CircleAlert,
    Copy,
    Link2Off,
    Loader2,
    RotateCcw,
    Sparkles,
    XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { notify } from '@/components/notify';
import { useConfirm } from '@/components/confirm';
import { useReauth } from '@/components/reauth';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Spinner } from '@/components/ui/spinner';
import { MetaExplanation } from '@/components/meta-explanation';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { legalLinks } from '@/lib/auth/contracts';
import {
    APP_SIGNUP_ERRORS,
    isMetaOrigin,
    isSignupPage,
    loginOptions,
    parseSignupMessage,
    SDK_URL,
    type SignupEvent,
} from '@/lib/embedded-signup';
import type {
    Schemas,
    TechProvider,
    TechProviderOnboarding,
    WhatsAppAccount,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    cancelOnboardingAction,
    connectedNumberAction,
    disconnectTechProviderAction,
    reconnectManagedAction,
    retryOnboardingAction,
    startOnboardingAction,
} from './actions';
import { Disconnected } from '../phone-numbers/token-health';

// ── Meta's JavaScript SDK ──────────────────────────────────────────────────

interface FBLoginResponse {
    authResponse?: { code?: string } | null;
    status?: string;
}

interface FBStatic {
    init(o: Record<string, unknown>): void;
    login(
        cb: (r: FBLoginResponse) => void,
        o: ReturnType<typeof loginOptions>,
    ): void;
}

declare global {
    interface Window {
        FB?: FBStatic;
        fbAsyncInit?: () => void;
    }
}

let sdk: Promise<FBStatic> | null = null;

/** Loads Meta's SDK once and initialises it with Messora's app. */
function loadSDK(appId: string, version: string): Promise<FBStatic> {
    if (sdk) return sdk;
    sdk = new Promise<FBStatic>((resolve, reject) => {
        const ready = () => {
            const fb = window.FB;
            if (!fb) return reject(new Error('sdk'));
            fb.init({
                appId,
                autoLogAppEvents: true,
                xfbml: false,
                version,
            });
            resolve(fb);
        };
        if (window.FB) return ready();
        window.fbAsyncInit = ready;
        const s = document.createElement('script');
        s.src = SDK_URL;
        s.async = true;
        s.defer = true;
        s.crossOrigin = 'anonymous';
        s.onerror = () => reject(new Error('sdk'));
        document.body.appendChild(s);
        setTimeout(() => reject(new Error('sdk timeout')), 20_000);
    }).catch((e) => {
        sdk = null;
        throw e;
    });
    return sdk;
}

/**
 * The relaxed CSP of this page belongs to its own document: after a soft
 * navigation from another page the browser still enforces the strict one,
 * so the page loads itself once more.
 */
function useOwnDocument(active: boolean) {
    useEffect(() => {
        if (!active) return;
        const nav = performance.getEntriesByType('navigation')[0] as
            PerformanceNavigationTiming | undefined;
        const loaded = nav ? new URL(nav.name).pathname : '';
        if (nav && !isSignupPage(loaded)) window.location.reload();
    }, [active]);
}

// ── The card ───────────────────────────────────────────────────────────────

type Phase =
    | { kind: 'idle' }
    | { kind: 'loading' }
    | { kind: 'popup' }
    | { kind: 'running'; coexistence: boolean }
    | { kind: 'done'; onboarding: TechProviderOnboarding }
    | { kind: 'failed'; onboarding: TechProviderOnboarding }
    | {
          kind: 'message';
          tone: 'info' | 'error';
          text: string;
          /** With a way to a person. */
          help?: boolean;
          explanation?: Schemas['MetaErrorExplanation'];
      };

const STEPS = ['exchange', 'claim', 'subscribe', 'register', 'finish'] as const;
/** A number that stays in the WhatsApp Business app is not registered. */
const APP_STEPS = [
    'exchange',
    'claim',
    'subscribe',
    'sync_contacts',
    'sync_history',
    'finish',
] as const;

const stepsOf = (
    coexistence: boolean,
): readonly ((typeof STEPS)[number] | (typeof APP_STEPS)[number])[] =>
    coexistence ? APP_STEPS : STEPS;

const SCOPES = [
    'whatsapp_business_management',
    'whatsapp_business_messaging',
    'business_management',
] as const;

/** Settings → WhatsApp / Meta → "Connect with Meta" (Embedded Signup). */
export function TechProviderCard({
    config,
    accounts,
    bare = false,
    onConnected,
}: {
    config: TechProvider;
    accounts: WhatsAppAccount[];
    /** In the setup wizard: no card, no title, no list of accounts. */
    bare?: boolean;
    onConnected?: () => void;
}) {
    const t = useT();
    const { guard } = useReauth();
    const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
    const [pinMode, setPinMode] = useState<'auto' | 'own'>('auto');
    const [pin, setPin] = useState('');
    // The number stays in the WhatsApp Business app, if this workspace may.
    const [numberKind, setNumberKind] = useState<'cloud' | 'app'>('cloud');
    const [confirmed, setConfirmed] = useState(false);
    // Without the switch only a number connected that way before may be
    // connected again.
    const mayApp =
        config.coexistence_enabled || config.coexistence_account_ids.length > 0;
    const inApp = mayApp && numberKind === 'app';
    const [, start] = useTransition();
    // What the popup said and what FB.login returned, joined when both are in.
    const session = useRef<SignupEvent | null>(null);
    const code = useRef<string | null>(null);
    const retryOf = useRef<string | null>(null);
    const reconnectOf = useRef<string | null>(null);
    // Whether the open popup is the coexistence one.
    const appPopup = useRef(false);
    useOwnDocument(true);

    const pinValid = pinMode === 'auto' || /^[0-9]{6}$/.test(pin);
    const ready = inApp ? confirmed : pinValid;

    const finished = useCallback(
        (o: TechProviderOnboarding) => {
            if (o.status === 'completed') {
                setPhase({ kind: 'done', onboarding: o });
                onConnected?.();
            } else {
                setPhase({ kind: 'failed', onboarding: o });
            }
        },
        [onConnected],
    );

    // What came of it takes the focus: the button it replaces is gone, or
    // the person comes back from Meta's window.
    const result = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (['done', 'failed', 'message', 'running'].includes(phase.kind))
            result.current?.focus();
    }, [phase.kind]);

    const submit = useCallback(() => {
        const s = session.current;
        const c = code.current;
        if (!s || !c || (s.kind !== 'finish' && s.kind !== 'finish_app'))
            return;
        const app = s.kind === 'finish_app';
        session.current = null;
        code.current = null;
        setPhase({ kind: 'running', coexistence: app });
        start(async () => {
            const again = retryOf.current;
            const account = reconnectOf.current;
            retryOf.current = null;
            reconnectOf.current = null;
            const r = await guard(() =>
                again
                    ? retryOnboardingAction(again, {
                          code: c,
                          kvkk_confirmed: app ? confirmed : undefined,
                      })
                    : startOnboardingAction({
                          code: c,
                          waba_id: s.wabaId,
                          phone_number_id:
                              s.kind === 'finish' ? s.phoneNumberId : undefined,
                          coexistence: app || undefined,
                          kvkk_confirmed: app ? confirmed : undefined,
                          business_id: s.businessId,
                          pin: !app && pinMode === 'own' ? pin : undefined,
                          reconnect_account_id: account ?? undefined,
                      }),
            );
            if (!r.ok) {
                setPhase({
                    kind: 'message',
                    tone: 'error',
                    text: r.message,
                    explanation: r.explanation,
                });
                return;
            }
            finished(r.data);
        });
    }, [confirmed, finished, guard, pin, pinMode]);

    // Meta's popup reports the outcome with a window message.
    useEffect(() => {
        const onMessage = (e: MessageEvent) => {
            if (!isMetaOrigin(e.origin)) return;
            const ev = parseSignupMessage(e.data);
            if (!ev) return;
            switch (ev.kind) {
                case 'finish':
                    session.current = ev;
                    submit();
                    break;
                case 'finish_app':
                    if (appPopup.current) {
                        session.current = ev;
                        submit();
                        break;
                    }
                    setPhase({
                        kind: 'message',
                        tone: 'error',
                        text: mayApp
                            ? t('channels.meta.tp.app.chooseFirst')
                            : t('channels.meta.tp.coexistence'),
                    });
                    break;
                case 'no_number':
                    setPhase({
                        kind: 'message',
                        tone: 'error',
                        text: t('channels.meta.tp.noNumber'),
                    });
                    break;
                case 'cancel':
                    setPhase({
                        kind: 'message',
                        tone: 'info',
                        text: t('channels.meta.tp.cancelledByUser'),
                        help: true,
                    });
                    break;
                case 'error': {
                    const known = APP_SIGNUP_ERRORS[ev.code ?? ''];
                    setPhase({
                        kind: 'message',
                        tone: 'error',
                        text: known
                            ? t(`channels.meta.tp.app.${known}`)
                            : t('channels.meta.tp.metaError', {
                                  message: ev.message || ev.code || '—',
                              }),
                    });
                    break;
                }
            }
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, [mayApp, submit, t]);

    /**
     * Opens Meta's popup; retrying an onboarding, or connecting a
     * disconnected account again, when given. app: the number stays in the
     * WhatsApp Business app.
     */
    const connect = (retry?: string, reconnect?: string, app = inApp) => {
        appPopup.current = app;
        retryOf.current = retry ?? null;
        reconnectOf.current = reconnect ?? null;
        session.current = null;
        code.current = null;
        setPhase({ kind: 'loading' });
        loadSDK(config.app_id, config.graph_api_version)
            .then((fb) => {
                setPhase({ kind: 'popup' });
                fb.login(
                    (res) => {
                        const c = res.authResponse?.code;
                        if (!c) {
                            // Closed without finishing; the message (if any)
                            // already said why.
                            setPhase((p) =>
                                p.kind === 'popup' ? { kind: 'idle' } : p,
                            );
                            return;
                        }
                        code.current = c;
                        submit();
                    },
                    loginOptions(config.configuration_id, app),
                );
            })
            .catch(() =>
                setPhase({
                    kind: 'message',
                    tone: 'error',
                    text: t('channels.meta.tp.sdkFailed'),
                }),
            );
    };

    /** Connects an account again that Messora connected: no popup. */
    const reconnectManaged = (id: string) => {
        setPhase({ kind: 'running', coexistence: false });
        start(async () => {
            const r = await guard(() => reconnectManagedAction(id));
            if (r.ok) finished(r.data);
            else
                setPhase({
                    kind: 'message',
                    tone: 'error',
                    text: r.message,
                    explanation: r.explanation,
                });
        });
    };

    const busy =
        phase.kind === 'loading' ||
        phase.kind === 'popup' ||
        phase.kind === 'running';
    const tpAccounts = accounts.filter(
        (a) => a.connection_method === 'tech_provider',
    );
    const unfinished = config.onboardings.filter(
        (o) => o.status === 'failed' || o.status === 'running',
    );

    const list = !bare && tpAccounts.length > 0 && (
        <section className="space-y-2">
            <h4 className="font-medium">
                {t('channels.meta.tp.accountsTitle')}
            </h4>
            <ul className="space-y-2" data-testid="tp-accounts">
                {tpAccounts.map((a) => {
                    const managed =
                        config.managed_account_ids?.includes(a.id) ?? false;
                    return (
                        <TPAccount
                            key={a.id}
                            account={a}
                            managed={managed}
                            coexistence={config.coexistence_account_ids.includes(
                                a.id,
                            )}
                            sync={
                                config.onboardings.find(
                                    (o) =>
                                        o.account_id === a.id &&
                                        o.status === 'completed',
                                )?.coexistence_sync ?? null
                            }
                            needsConfirm={!inApp}
                            disabled={busy || (!managed && !ready)}
                            onReconnect={() =>
                                managed
                                    ? reconnectManaged(a.id)
                                    : connect(undefined, a.id)
                            }
                        />
                    );
                })}
            </ul>
        </section>
    );

    const connectForm = (
        <>
            {!inApp && (
                <div
                    className="rounded-xl border border-warning/50 bg-warning/10 px-4 py-3"
                    data-testid="tp-number-note"
                >
                    <p className="font-medium">
                        {t('channels.meta.tp.numberTitle')}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                        {t('channels.meta.tp.numberBody')}
                    </p>
                </div>
            )}

            {mayApp && (
                <NumberKind
                    reconnectOnly={!config.coexistence_enabled}
                    value={numberKind}
                    onChange={setNumberKind}
                    confirmed={confirmed}
                    onConfirm={setConfirmed}
                />
            )}

            <div className="flex flex-wrap items-center gap-3">
                <Button
                    onClick={() => connect()}
                    disabled={
                        busy || !ready || (inApp && !config.coexistence_enabled)
                    }
                    data-testid="tp-connect"
                    size="lg"
                    className="w-full bg-[#1877F2] text-white hover:bg-[#1877F2]/90 sm:w-auto"
                >
                    {busy ? <Spinner /> : <MetaMark />}{' '}
                    {tpAccounts.length > 0 && !bare
                        ? t('channels.meta.tp.connectAnother')
                        : t('channels.meta.tp.connect')}
                </Button>
                <span role="status" className="text-muted-foreground">
                    {phase.kind === 'loading' &&
                        t('channels.meta.tp.sdkLoading')}
                    {phase.kind === 'popup' && t('channels.meta.tp.popupOpen')}
                </span>
            </div>

            <details className="group rounded-xl border" data-testid="tp-more">
                <summary className="flex cursor-pointer items-center gap-2 rounded-xl px-4 py-3 font-medium select-none">
                    <ChevronRight
                        aria-hidden
                        className="size-4 transition-transform group-open:rotate-90"
                    />
                    {t('channels.meta.tp.more')}
                </summary>
                <div className="space-y-5 px-4 pb-4">
                    <section className="space-y-1.5" data-testid="tp-billing">
                        <h4 className="font-medium">
                            {t('channels.meta.tp.billingTitle')}
                        </h4>
                        <p className="text-muted-foreground">
                            {t('channels.meta.tp.billingHint')}
                        </p>
                    </section>
                    <section className="space-y-1.5">
                        <h4 className="font-medium">
                            {t('channels.meta.tp.permissionsTitle')}
                        </h4>
                        <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                            {SCOPES.map((s) => (
                                <li key={s}>
                                    {t(`channels.meta.tp.scopes.${s}`)}{' '}
                                    <code className="font-mono text-xs break-all">
                                        ({s})
                                    </code>
                                </li>
                            ))}
                        </ul>
                        <p className="text-muted-foreground">
                            {t('channels.meta.tp.revoke')}
                        </p>
                    </section>
                    {!inApp && (
                        <section className="space-y-2">
                            <h4 className="font-medium" id="tp-pin">
                                {t('channels.meta.tp.pinTitle')}
                            </h4>
                            <p className="text-muted-foreground">
                                {t('channels.meta.tp.pinHint')}
                            </p>
                            <RadioCards
                                value={pinMode}
                                onValueChange={(v) =>
                                    setPinMode(v as 'auto' | 'own')
                                }
                                className="sm:grid-cols-2"
                                aria-labelledby="tp-pin"
                            >
                                <RadioCard
                                    value="auto"
                                    data-testid="tp-pin-auto"
                                >
                                    {t('channels.meta.tp.pinAuto')}
                                </RadioCard>
                                <RadioCard value="own" data-testid="tp-pin-own">
                                    {t('channels.meta.tp.pinOwn')}
                                </RadioCard>
                            </RadioCards>
                            {pinMode === 'own' && (
                                <div className="max-w-48 space-y-1.5">
                                    <Label htmlFor="tp-pin-input">
                                        {t('channels.meta.tp.pinLabel')}
                                    </Label>
                                    <Input
                                        id="tp-pin-input"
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
                                        aria-invalid={pin !== '' && !pinValid}
                                    />
                                    {pin !== '' && !pinValid && (
                                        <p className="text-xs text-destructive">
                                            {t('channels.meta.tp.pinInvalid')}
                                        </p>
                                    )}
                                </div>
                            )}
                        </section>
                    )}
                </div>
            </details>
        </>
    );

    const content = (
        <>
            {/* What happened comes first; the way in is gone once connected. */}
            <div
                ref={result}
                tabIndex={-1}
                className="outline-none empty:hidden"
            >
                {phase.kind === 'running' && (
                    <Progress coexistence={phase.coexistence} />
                )}
                {phase.kind === 'message' && (
                    <Alert
                        variant={
                            phase.tone === 'error' ? 'destructive' : 'default'
                        }
                        role="status"
                    >
                        <CircleAlert />
                        <AlertDescription>
                            {phase.explanation ? (
                                <MetaExplanation
                                    explanation={phase.explanation}
                                />
                            ) : (
                                <p>
                                    {phase.text}{' '}
                                    {phase.help && (
                                        <Link
                                            href="/support"
                                            className="font-medium text-primary underline underline-offset-2"
                                        >
                                            {t('channels.meta.tp.askSupport')}
                                        </Link>
                                    )}
                                </p>
                            )}
                        </AlertDescription>
                    </Alert>
                )}
                {phase.kind === 'done' && (
                    <Success onboarding={phase.onboarding} />
                )}
                {phase.kind === 'failed' && (
                    <Failure
                        onboarding={phase.onboarding}
                        confirmed={inApp && confirmed}
                        onConnect={connect}
                        onResult={finished}
                    />
                )}
            </div>

            {unfinished.length > 0 &&
                phase.kind !== 'failed' &&
                phase.kind !== 'done' && (
                    <section className="space-y-2">
                        <h4 className="font-medium">
                            {t('channels.meta.tp.unfinished')}
                        </h4>
                        {unfinished.map((o) => (
                            <Failure
                                key={o.id}
                                onboarding={o}
                                confirmed={inApp && confirmed}
                                onConnect={connect}
                                onResult={finished}
                            />
                        ))}
                    </section>
                )}

            {list}

            {phase.kind === 'done'
                ? !bare && (
                      <Button
                          variant="outline"
                          onClick={() => setPhase({ kind: 'idle' })}
                      >
                          {t('channels.meta.tp.connectAnother')}
                      </Button>
                  )
                : bare && accounts.length > 0
                  ? null
                  : connectForm}
        </>
    );

    if (bare)
        return (
            <div className="space-y-5 text-sm" data-testid="tech-provider-card">
                {content}
            </div>
        );
    return (
        <Card data-testid="tech-provider-card">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Sparkles className="size-4" />
                    {t('channels.meta.tp.title')}
                </CardTitle>
                <CardDescription>
                    {t('channels.meta.tp.description')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 text-sm">{content}</CardContent>
        </Card>
    );
}

function MetaMark() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden className="size-4 fill-current">
            <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07" />
        </svg>
    );
}

/**
 * Whether the number is only Messora's or stays in the WhatsApp Business
 * app too. The second one hands over contacts and chats, once, so it needs
 * the data protection confirmation before Meta's popup opens.
 */
function NumberKind({
    reconnectOnly,
    value,
    onChange,
    confirmed,
    onConfirm,
}: {
    /** New numbers of this kind cannot be connected. */
    reconnectOnly: boolean;
    value: 'cloud' | 'app';
    onChange: (v: 'cloud' | 'app') => void;
    confirmed: boolean;
    onConfirm: (v: boolean) => void;
}) {
    const t = useT();
    const locale = useLocale();
    return (
        <section className="space-y-3" data-testid="tp-number-kind">
            <h4 className="font-medium" id="tp-kind">
                {t('channels.meta.tp.kindTitle')}
            </h4>
            <RadioCards
                value={value}
                onValueChange={(v) => onChange(v as 'cloud' | 'app')}
                className="sm:grid-cols-2"
                aria-labelledby="tp-kind"
            >
                <RadioCard value="cloud" data-testid="tp-kind-cloud">
                    {t('channels.meta.tp.kindCloud')}
                    <span className="block text-xs font-normal text-muted-foreground">
                        {t('channels.meta.tp.kindCloudHint')}
                    </span>
                </RadioCard>
                <RadioCard value="app" data-testid="tp-kind-app">
                    {t('channels.meta.tp.kindApp')}
                    <span className="block text-xs font-normal text-muted-foreground">
                        {t('channels.meta.tp.kindAppHint')}
                    </span>
                </RadioCard>
            </RadioCards>
            {value === 'app' && (
                <div className="space-y-3 rounded-lg border p-4">
                    {reconnectOnly && (
                        <p data-testid="tp-reconnect-only">
                            {t('channels.meta.tp.app.reconnectOnly')}
                        </p>
                    )}
                    <ul className="list-disc space-y-1.5 pl-4 text-muted-foreground">
                        <li>{t('channels.meta.tp.app.once')}</li>
                        <li>{t('channels.meta.tp.app.speed')}</li>
                        <li>{t('channels.meta.tp.app.devices')}</li>
                    </ul>
                    <p>
                        {t('channels.meta.tp.app.controller')}{' '}
                        <a
                            href={legalLinks(locale).dpa}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium underline underline-offset-2"
                        >
                            {t('channels.meta.tp.app.dpa')}
                        </a>
                    </p>
                    <div className="flex items-start gap-2">
                        <Checkbox
                            id="tp-kvkk"
                            checked={confirmed}
                            onCheckedChange={(v) => onConfirm(v === true)}
                            aria-required
                            className="mt-0.5"
                            data-testid="tp-kvkk"
                        />
                        <Label
                            htmlFor="tp-kvkk"
                            className="leading-snug font-normal"
                        >
                            {t('channels.meta.tp.app.confirm')}
                        </Label>
                    </div>
                </div>
            )}
        </section>
    );
}

/** The steps while the server connects (it answers at the end). */
function Progress({ coexistence }: { coexistence: boolean }) {
    const t = useT();
    return (
        <ol className="space-y-1.5" role="status" data-testid="tp-progress">
            <li className="flex items-center gap-2 font-medium">
                <Loader2 className="size-4 animate-spin" />
                {t('channels.meta.tp.running')}
            </li>
            {stepsOf(coexistence).map((s) => (
                <li
                    key={s}
                    className="flex items-center gap-2 pl-6 text-muted-foreground"
                >
                    {t(`channels.meta.tp.steps.${s}`)}
                </li>
            ))}
        </ol>
    );
}

function StepList({ onboarding: o }: { onboarding: TechProviderOnboarding }) {
    const t = useT();
    const steps = stepsOf(o.coexistence);
    const at = steps.findIndex((s) => s === o.step);
    return (
        <ol className="space-y-1">
            {steps.map((s, i) => {
                const done = o.status === 'completed' || (at >= 0 && i < at);
                const failed = o.status === 'failed' && i === at;
                const Icon = done ? CheckCircle2 : failed ? XCircle : null;
                return (
                    <li
                        key={s}
                        className={cn(
                            'flex items-center gap-2',
                            done && 'text-foreground',
                            failed && 'text-destructive',
                            !done && !failed && 'text-muted-foreground',
                        )}
                        data-state={
                            done ? 'done' : failed ? 'failed' : 'pending'
                        }
                    >
                        {Icon ? (
                            <Icon className="size-4" />
                        ) : (
                            <span className="size-4" />
                        )}
                        {t(`channels.meta.tp.steps.${s}`)}
                    </li>
                );
            })}
        </ol>
    );
}

/** Where the transfer from the WhatsApp Business app stands. */
function SyncStatus({ sync }: { sync: Schemas['CoexistenceSync'] }) {
    const t = useT();
    return (
        <div className="space-y-0.5 text-sm" data-testid="tp-sync">
            <p className="font-medium">{t('channels.meta.tp.app.syncTitle')}</p>
            {(['contacts', 'history'] as const).map((k) => (
                <p key={k} data-kind={k} data-state={sync[k]}>
                    {t(`channels.meta.tp.app.${k}`)}:{' '}
                    {t(`channels.meta.tp.app.states.${sync[k]}`)}
                </p>
            ))}
            {(sync.contacts === 'requested_elsewhere' ||
                sync.history === 'requested_elsewhere') && (
                <p className="text-muted-foreground">
                    {t('channels.meta.tp.app.elsewhereHint')}
                </p>
            )}
        </div>
    );
}

const WHATSAPP_MANAGER = 'https://business.facebook.com/wa/manage/home/';

function Success({ onboarding: o }: { onboarding: TechProviderOnboarding }) {
    const t = useT();
    const [phone, setPhone] = useState('');
    useEffect(() => {
        let live = true;
        void connectedNumberAction(o.phone_number_id).then((n) => {
            if (live) setPhone(n);
        });
        return () => {
            live = false;
        };
    }, [o.phone_number_id]);
    return (
        <Alert data-testid="tp-success" role="status">
            <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" />
            <AlertTitle>
                {t('channels.meta.tp.success', { name: o.name })}
            </AlertTitle>
            <AlertDescription className="space-y-4">
                {phone && (
                    <p>{t('channels.meta.tp.successNumber', { phone })}</p>
                )}
                {o.pin && (
                    <div
                        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-warning/50 bg-warning/10 p-4 text-foreground"
                        data-testid="tp-pin-shown"
                    >
                        <strong className="font-mono text-2xl tracking-widest">
                            {o.pin}
                        </strong>
                        <p className="min-w-0 flex-1 basis-56">
                            {t('channels.meta.tp.pinShown')}
                        </p>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                navigator.clipboard
                                    .writeText(o.pin ?? '')
                                    .then(() =>
                                        toast.success(
                                            t('channels.meta.tp.pinCopied'),
                                        ),
                                    )
                                    .catch(() => undefined)
                            }
                        >
                            <Copy /> {t('channels.meta.tp.pinCopy')}
                        </Button>
                    </div>
                )}
                {o.coexistence_sync && (
                    <>
                        <SyncStatus sync={o.coexistence_sync} />
                        {(o.coexistence_sync.contacts === 'requested' ||
                            o.coexistence_sync.history === 'requested') && (
                            <p>{t('channels.meta.tp.app.once')}</p>
                        )}
                    </>
                )}
                <p data-testid="tp-payment-method">
                    {t('channels.meta.tp.paymentMethod')}{' '}
                    <a
                        href={WHATSAPP_MANAGER}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary underline underline-offset-2"
                    >
                        {t('channels.meta.tp.paymentMethodLink')}
                    </a>
                </p>
            </AlertDescription>
        </Alert>
    );
}

/** A failed onboarding: where it stopped, why, and how to go on. */
function Failure({
    onboarding: o,
    confirmed,
    onConnect,
    onResult,
}: {
    onboarding: TechProviderOnboarding;
    /** The data protection confirmation is ticked above. */
    confirmed: boolean;
    onConnect: (
        retry: string | undefined,
        reconnect: undefined,
        app: boolean,
    ) => void;
    onResult: (o: TechProviderOnboarding) => void;
}) {
    const t = useT();
    const { guard } = useReauth();
    const ask = useConfirm();
    const [pending, start] = useTransition();
    const [newPin, setNewPin] = useState('');
    const needsCode =
        o.error_code === 'code_required' || o.error_code === 'code_invalid';
    const needsPin =
        o.step === 'register' && o.error_code === 'register_failed';
    const needsLeft = o.error_code === 'left_app_unconfirmed';
    const [left, setLeft] = useState(false);
    const sync = o.coexistence_sync;
    const requested = [sync?.contacts, sync?.history].some(
        (v) => v === 'requested' || v === 'transferred_earlier',
    );
    const key =
        `channels.meta.tp.errors.${o.error_code ?? 'internal'}` as MessageKey;
    const explained = t(key);
    const reason = explained === key ? (o.error_message ?? '') : explained;

    const retry = () =>
        start(async () => {
            const r = await guard(() =>
                retryOnboardingAction(o.id, {
                    pin: /^[0-9]{6}$/.test(newPin) ? newPin : undefined,
                    left_app_confirmed: needsLeft ? left : undefined,
                }),
            );
            if (!r.ok) void notify(r);
            else onResult(r.data);
        });
    const cancel = async () => {
        if (
            o.cancel_loses_data &&
            !(await ask({
                title: t('channels.meta.tp.app.cancelTitle'),
                description: t('channels.meta.tp.app.cancelBody'),
                confirmLabel: t('channels.meta.tp.cancel'),
                destructive: true,
            }))
        )
            return;
        start(async () => {
            const r = await guard(() => cancelOnboardingAction(o.id));
            if (r.ok) toast.success(r.message);
            else void notify(r);
        });
    };

    return (
        <Alert
            variant="destructive"
            data-testid="tp-failure"
            data-step={o.step}
            data-code={o.error_code ?? ''}
        >
            <XCircle />
            <AlertTitle>
                {t('channels.meta.tp.failed', {
                    step: t(
                        `channels.meta.tp.steps.${o.step === 'done' ? 'finish' : o.step}` as MessageKey,
                    ),
                })}{' '}
                <span className="font-mono text-xs">{o.waba_id}</span>
            </AlertTitle>
            <AlertDescription className="space-y-3">
                {o.explanation ? (
                    <MetaExplanation explanation={o.explanation} />
                ) : (
                    <>
                        <p>{reason}</p>
                        {o.error_message && reason !== o.error_message && (
                            <p className="text-xs opacity-80">
                                {o.error_message}
                            </p>
                        )}
                    </>
                )}
                <StepList onboarding={o} />
                {sync && requested && <SyncStatus sync={sync} />}
                {needsLeft && (
                    <div className="flex items-start gap-2">
                        <Checkbox
                            id={`tp-left-${o.id}`}
                            checked={left}
                            onCheckedChange={(v) => setLeft(v === true)}
                            className="mt-0.5"
                            data-testid="tp-left-app"
                        />
                        <Label
                            htmlFor={`tp-left-${o.id}`}
                            className="leading-snug font-normal"
                        >
                            {t('channels.meta.tp.app.leftConfirm')}
                        </Label>
                    </div>
                )}
                {needsCode && o.coexistence && !confirmed && (
                    <p>{t('channels.meta.tp.app.confirmFirst')}</p>
                )}
                {needsPin && (
                    <div className="max-w-48 space-y-1.5">
                        <Label htmlFor={`tp-new-pin-${o.id}`}>
                            {t('channels.meta.tp.pinLabel')}
                        </Label>
                        <Input
                            id={`tp-new-pin-${o.id}`}
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={6}
                            value={newPin}
                            onChange={(e) =>
                                setNewPin(e.target.value.replace(/\D/g, ''))
                            }
                        />
                    </div>
                )}
                <div className="flex flex-wrap gap-2">
                    {needsCode ? (
                        <Button
                            size="sm"
                            onClick={() =>
                                onConnect(o.id, undefined, o.coexistence)
                            }
                            disabled={pending || (o.coexistence && !confirmed)}
                        >
                            <MetaMark /> {t('channels.meta.tp.retryWithMeta')}
                        </Button>
                    ) : (
                        <Button
                            size="sm"
                            onClick={retry}
                            disabled={
                                pending ||
                                (needsLeft && !left) ||
                                (newPin !== '' && !/^[0-9]{6}$/.test(newPin))
                            }
                            data-testid="tp-retry"
                        >
                            {pending ? <Spinner /> : <RotateCcw />}{' '}
                            {t('channels.meta.tp.retry')}
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={cancel}
                        disabled={pending}
                        data-testid="tp-cancel"
                    >
                        {t('channels.meta.tp.cancel')}
                    </Button>
                </div>
            </AlertDescription>
        </Alert>
    );
}

function TPAccount({
    account: a,
    managed,
    coexistence,
    sync,
    needsConfirm,
    disabled,
    onReconnect,
}: {
    account: WhatsAppAccount;
    /** Messora connected it: it is connected again without Meta's popup. */
    managed: boolean;
    /** Its number is also used in the WhatsApp Business app. */
    coexistence: boolean;
    sync: Schemas['CoexistenceSync'] | null;
    /** The kind of number and the confirmation are still to be chosen. */
    needsConfirm: boolean;
    disabled: boolean;
    onReconnect: () => void;
}) {
    const t = useT();
    const { guard } = useReauth();
    const [pending, start] = useTransition();
    const disconnect = () =>
        start(async () => {
            const r = await guard(() => disconnectTechProviderAction(a.id));
            if (!r.ok) {
                void notify(r);
                return;
            }
            toast.success(r.message);
            if (r.data.warning) toast.warning(r.data.warning);
        });
    return (
        <li
            id={`account-${a.id}`}
            className="flex flex-wrap items-center gap-2 rounded-lg border p-3"
        >
            <span className="font-medium">{a.name}</span>
            <span className="font-mono text-xs text-muted-foreground">
                {a.waba_id}
            </span>
            <Badge variant={a.status === 'active' ? 'secondary' : 'outline'}>
                {t(`channels.accounts.statuses.${a.status}`)}
            </Badge>
            {coexistence && (
                <Badge variant="outline">
                    {t('channels.numbers.coexistence')}
                </Badge>
            )}
            {sync && a.status === 'active' && (
                <div className="order-last basis-full">
                    <SyncStatus sync={sync} />
                </div>
            )}
            {a.status === 'disconnected' && (
                <div className="order-last basis-full">
                    <Disconnected
                        account={a}
                        action={
                            <>
                                <p>
                                    {t(
                                        managed
                                            ? 'channels.accounts.disconnected.reconnectManagedHint'
                                            : 'channels.accounts.disconnected.reconnectHint',
                                    )}
                                </p>
                                {!managed && coexistence && needsConfirm && (
                                    <p>
                                        {t('channels.meta.tp.app.confirmFirst')}
                                    </p>
                                )}
                                <Button
                                    size="sm"
                                    disabled={
                                        disabled ||
                                        (!managed &&
                                            coexistence &&
                                            needsConfirm)
                                    }
                                    onClick={onReconnect}
                                    data-testid="tp-reconnect"
                                >
                                    {managed ? <RotateCcw /> : <MetaMark />}{' '}
                                    {t(
                                        managed
                                            ? 'channels.accounts.disconnected.reconnectManaged'
                                            : 'channels.accounts.disconnected.reconnect',
                                    )}
                                </Button>
                            </>
                        }
                    />
                </div>
            )}
            {managed && a.status === 'disabled' && (
                <Button
                    size="sm"
                    variant="outline"
                    className="ml-auto"
                    disabled={disabled}
                    onClick={onReconnect}
                    data-testid="tp-reconnect"
                >
                    <RotateCcw />{' '}
                    {t('channels.accounts.disconnected.reconnectManaged')}
                </Button>
            )}
            {a.status !== 'disabled' && (
                <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button
                            size="sm"
                            variant="outline"
                            className="ml-auto"
                            disabled={pending}
                        >
                            {pending ? <Spinner /> : <Link2Off />}{' '}
                            {t('channels.meta.tp.disconnect')}
                        </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>
                                {t('channels.meta.tp.disconnectTitle', {
                                    name: a.name,
                                })}
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                                {t('channels.meta.tp.disconnectBody')}
                                {coexistence &&
                                    ` ${t('channels.meta.tp.app.disconnect')}`}
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>
                                {t('common.cancel')}
                            </AlertDialogCancel>
                            <AlertDialogAction
                                variant="destructive"
                                onClick={disconnect}
                            >
                                {t('channels.meta.tp.disconnect')}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}
        </li>
    );
}
