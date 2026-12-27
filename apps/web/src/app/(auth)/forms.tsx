'use client';

import Link from 'next/link';
import {
    startTransition,
    useActionState,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    AlertCircle,
    ArrowLeft,
    CheckCircle2,
    KeyRound,
    MailCheck,
    ShieldCheck,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Combobox } from '@/components/ui/combobox';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import {
    AUTH_ERROR_CODES,
    legalLinks,
    localizedSiteLink,
} from '@/lib/auth/contracts';
import type { SignupAttribution } from '@/lib/attribution';
import { PASSWORD_MIN } from '@/lib/auth/password-strength';
import { countryOptions } from '@/lib/countries';
import { legalLinksFor, suggestRegion, TURKEY } from '@/lib/region';
import {
    AuthField,
    AuthSubmit,
    ErrorSummary,
    FormAlert,
    OtpInput,
    PasswordField,
} from './_components/fields';
import { AuthCard } from './_components/auth-card';
import { Turnstile } from './_components/turnstile';
import { rules, useAuthForm } from './_components/use-auth-form';
import {
    acceptInvitationAction,
    emailCodeAction,
    resendEmailCodeAction,
    confirmEmailChangeAction,
    forgotPasswordAction,
    loginAction,
    resendVerificationAction,
    resetPasswordAction,
    signupAction,
    verifyEmailAction,
    verifyMfaAction,
    type ResendState,
} from './actions';

/** The server's overall message, unless it is only about fields. */
function ServerAlert({
    state,
}: {
    state: {
        ok: boolean;
        code?: string;
        message?: string;
        fieldErrors?: Record<string, string>;
    } | null;
}) {
    if (!state || state.ok || !state.message) return null;
    if (
        state.code === 'VALIDATION_ERROR' &&
        state.fieldErrors &&
        Object.keys(state.fieldErrors).length > 0 &&
        // The link's token is a hidden field: nothing else would speak.
        !state.fieldErrors.token
    ) {
        return null;
    }
    return (
        <FormAlert>
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{state.message}</span>
        </FormAlert>
    );
}

function useCommonRules() {
    const t = useT();
    return {
        email: rules.email(
            t('auth.validation.required'),
            t('auth.validation.email'),
        ),
        required: rules.required(t('auth.validation.required')),
        newPassword: rules.minLength(
            PASSWORD_MIN,
            t('auth.validation.required'),
            t('auth.validation.passwordMin'),
        ),
    };
}

/**
 * The workspace a link into the shared app host names (`?workspace=<id>`):
 * its tokens are looked up there.
 */
function WorkspaceField({ workspace }: { workspace?: string }) {
    return workspace ? (
        <input type="hidden" name="workspace" value={workspace} />
    ) : null;
}

export function LoginForm({
    next,
    canReset,
    workspace,
    email,
}: {
    /** Filled in after a sign-up in this browser. */
    email?: string;
    next: string;
    canReset: boolean;
    /** The workspace a link names (shared app host). */
    workspace?: string;
}) {
    const t = useT();
    const r = useCommonRules();
    const f = useAuthForm(loginAction, {
        email: r.email,
        password: r.required,
    });
    const code = f.state && !f.state.ok ? f.state.code : null;
    return (
        <div className="flex flex-col gap-5">
            {code === AUTH_ERROR_CODES.emailNotVerified && (
                <div className="flex flex-col gap-3" role="alert">
                    <FormAlert tone="info">
                        <MailCheck
                            className="mt-0.5 size-4 shrink-0 text-primary"
                            aria-hidden
                        />
                        <span>
                            <strong className="block font-semibold">
                                {t('auth.login.notVerifiedTitle')}
                            </strong>
                            {t('auth.login.notVerifiedBody')}
                        </span>
                    </FormAlert>
                    <ResendVerificationForm
                        email={f.values.email || null}
                        initialCooldown={0}
                    />
                </div>
            )}
            {code === AUTH_ERROR_CODES.passwordResetRequired && (
                <FormAlert tone="info">
                    <KeyRound
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden
                    />
                    <span>
                        <strong className="block font-semibold">
                            {t('auth.login.resetRequiredTitle')}
                        </strong>
                        {t('auth.login.resetRequiredBody')}{' '}
                        <Link
                            href="/forgot-password"
                            className="font-medium text-primary underline underline-offset-2"
                        >
                            {t('auth.login.resetRequiredLink')}
                        </Link>
                    </span>
                </FormAlert>
            )}
            <form {...f.formProps} className="flex flex-col gap-5">
                <input type="hidden" name="next" value={next} />
                <WorkspaceField workspace={workspace} />
                <ErrorSummary
                    title={t('auth.validation.summary', {
                        count: Object.values(f.summaryErrors).filter(Boolean)
                            .length,
                    })}
                    errors={f.summaryErrors}
                    labels={{
                        email: t('auth.email'),
                        password: t('auth.password'),
                    }}
                    summaryRef={f.summaryRef}
                />
                {code !== AUTH_ERROR_CODES.emailNotVerified &&
                    code !== AUTH_ERROR_CODES.passwordResetRequired && (
                        <ServerAlert state={f.answer} />
                    )}
                <AuthField
                    label={t('auth.email')}
                    name="email"
                    defaultValue={f.values.email ?? email}
                    type="email"
                    inputMode="email"
                    autoComplete="username webauthn"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    autoFocus={!email}
                    error={f.errorFor('email')}
                />
                <div className="flex flex-col gap-1">
                    <PasswordField
                        label={t('auth.password')}
                        name="password"
                        autoComplete="current-password"
                        required
                        autoFocus={!!email}
                        error={f.errorFor('password')}
                    />
                </div>
                <div className="-my-1 flex flex-wrap items-center justify-between gap-x-4">
                    <Label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-normal">
                        <Checkbox
                            name="remember"
                            defaultChecked={
                                f.values.remember !== undefined || !f.state
                            }
                            className="size-[18px] rounded-[5px]"
                        />
                        {t('auth.login.remember')}
                    </Label>
                    {canReset && (
                        <Link
                            href="/forgot-password"
                            onClick={(e) => carryEmail(e.currentTarget)}
                            className="inline-flex min-h-11 items-center rounded-md text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                            {t('auth.login.forgot')}
                        </Link>
                    )}
                </div>
                <AuthSubmit>{t('auth.login.submit')}</AuthSubmit>
            </form>
        </div>
    );
}

/** The code sent by e-mail, with "send again" below it. */
export function EmailCodeForm({
    next,
    email,
    sent,
    cooldown,
}: {
    next: string;
    email: string;
    /** Whether the first e-mail went out. */
    sent: boolean;
    /** Seconds until a new code may be asked for. */
    cooldown: number;
}) {
    const t = useT();
    const f = useAuthForm(emailCodeAction, {
        code: (v) =>
            /^\d{6}$/.test(v) ? undefined : t('auth.validation.code'),
    });
    const [resent, resend] = useActionState(resendEmailCodeAction, null);
    const left = useCooldown(resent, cooldown);
    // The page was made before a later "send again".
    const delivered = resent ? resent.status === 'sent' || sent : sent;
    return (
        <div className="flex flex-col gap-5">
            {!delivered && !resent && (
                <FormAlert>
                    <AlertCircle
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden
                    />
                    <span>
                        <strong className="block font-semibold">
                            {t('auth.emailCode.notSentTitle')}
                        </strong>
                        {t('auth.emailCode.notSent')}
                    </span>
                </FormAlert>
            )}
            {resent?.status === 'sent' && (
                <FormAlert tone="success">
                    <CheckCircle2
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden
                    />
                    <span>{t('auth.emailCode.resent')}</span>
                </FormAlert>
            )}
            {resent?.status === 'error' && resent.message && (
                <FormAlert>
                    <AlertCircle
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden
                    />
                    <span>{resent.message}</span>
                </FormAlert>
            )}
            <form {...f.formProps} className="flex flex-col gap-5">
                <input type="hidden" name="next" value={next} />
                <ServerAlert state={f.answer} />
                {delivered && (
                    <p className="text-sm wrap-anywhere text-muted-foreground">
                        {t('auth.emailCode.sentTo', { email })}
                    </p>
                )}
                <OtpInput
                    name="code"
                    label={t('auth.emailCode.label')}
                    autoFocus
                    error={f.errorFor('code')}
                />
                <AuthSubmit>{t('auth.emailCode.submit')}</AuthSubmit>
            </form>
            <form action={resend} className="flex flex-col gap-2">
                <AuthSubmitWhen disabled={left > 0} variant="outline">
                    {left > 0
                        ? t('auth.emailCode.resendIn', { seconds: left })
                        : t('auth.emailCode.resend')}
                </AuthSubmitWhen>
                {delivered && (
                    <p className="text-center text-xs text-muted-foreground">
                        {t('auth.emailCode.spam')}
                    </p>
                )}
            </form>
        </div>
    );
}

export function VerifyForm({ next }: { next: string }) {
    const t = useT();
    const [recovery, setRecovery] = useState(false);
    const f = useAuthForm(
        verifyMfaAction,
        recovery
            ? { recovery_code: rules.required(t('auth.validation.required')) }
            : {
                  code: (v) =>
                      /^\d{6}$/.test(v) ? undefined : t('auth.validation.code'),
              },
    );
    return (
        <form {...f.formProps} className="flex flex-col gap-5">
            <input type="hidden" name="next" value={next} />
            <ServerAlert state={f.answer} />
            {recovery ? (
                <AuthField
                    key="recovery"
                    label={t('auth.verify.recoveryCode')}
                    name="recovery_code"
                    placeholder="xxxxx-xxxxx"
                    autoComplete="one-time-code"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="font-mono tracking-wider"
                    required
                    autoFocus
                    hint={t('auth.verify.recoveryDescription')}
                    error={f.errorFor('recovery_code')}
                />
            ) : (
                <p className="text-sm text-muted-foreground">
                    {t('auth.verify.description')}
                </p>
            )}
            {!recovery && (
                <OtpInput
                    key="code"
                    name="code"
                    label={t('auth.verify.authenticatorCode')}
                    autoFocus
                    error={f.errorFor('code')}
                />
            )}
            <AuthSubmit>{t('auth.verify.submit')}</AuthSubmit>
            <div className="flex flex-col items-center gap-1">
                <Button
                    type="button"
                    variant="link"
                    className="h-11 text-sm"
                    onClick={() => setRecovery((v) => !v)}
                >
                    <KeyRound aria-hidden />
                    {recovery
                        ? t('auth.verify.useApp')
                        : t('auth.verify.useRecovery')}
                </Button>
            </div>
        </form>
    );
}

export function AcceptInvitationForm({
    token,
    email,
    accountExists = false,
    workspace,
}: {
    token: string;
    email: string;
    accountExists?: boolean;
    workspace?: string;
}) {
    const t = useT();
    const r = useCommonRules();
    const f = useAuthForm(
        acceptInvitationAction,
        accountExists
            ? { password: r.required }
            : { name: r.required, password: r.newPassword },
    );
    const [name, setName] = useState('');
    // An account with two-factor sign-in gives its code as well.
    const askCode =
        f.answer?.ok === false &&
        (f.answer.code === 'MFA_CODE_REQUIRED' ||
            f.answer.code === 'MFA_INVALID');
    return (
        <form {...f.formProps} className="flex flex-col gap-5">
            <input type="hidden" name="token" value={token} />
            <WorkspaceField workspace={workspace} />
            <ErrorSummary
                title={t('auth.validation.summary', {
                    count: Object.values(f.summaryErrors).filter(Boolean)
                        .length,
                })}
                errors={f.summaryErrors}
                labels={{
                    name: t('auth.yourName'),
                    password: t('auth.password'),
                }}
                summaryRef={f.summaryRef}
            />
            <ServerAlert state={f.answer} />
            <AuthField
                label={t('auth.email')}
                name="email_display"
                value={email}
                // Lets password managers save the new password for it.
                autoComplete="username"
                readOnly
                className="bg-muted text-muted-foreground dark:bg-input/20"
            />
            {accountExists ? (
                <>
                    <FormAlert tone="info">
                        <KeyRound
                            className="mt-0.5 size-4 shrink-0 text-primary"
                            aria-hidden
                        />
                        <span>{t('auth.invite.existingAccount')}</span>
                    </FormAlert>
                    <PasswordField
                        label={t('auth.password')}
                        name="password"
                        autoComplete="current-password"
                        required
                        autoFocus
                        error={f.errorFor('password')}
                    />
                    {askCode && (
                        <AuthField
                            label={t('auth.invite.code')}
                            name="code"
                            autoComplete="one-time-code"
                            required
                            maxLength={40}
                        />
                    )}
                    <AuthSubmit>{t('auth.invite.submitExisting')}</AuthSubmit>
                </>
            ) : (
                <>
                    <AuthField
                        label={t('auth.yourName')}
                        name="name"
                        defaultValue={f.values.name}
                        autoComplete="name"
                        required
                        maxLength={120}
                        autoFocus
                        onChange={(e) => setName(e.target.value)}
                        error={f.errorFor('name')}
                    />
                    <PasswordField
                        label={t('auth.password')}
                        name="password"
                        autoComplete="new-password"
                        required
                        meter
                        personal={[name, email]}
                        hint={t('auth.passwordHint')}
                        error={f.errorFor('password')}
                    />
                    <AuthSubmit>{t('auth.invite.submit')}</AuthSubmit>
                </>
            )}
        </form>
    );
}

const CARRIED_EMAIL = 'messora_forgot_email';

/** Takes the address typed at sign-in along to "forgot password". */
function carryEmail(link: HTMLElement) {
    const input = link
        .closest('form')
        ?.querySelector<HTMLInputElement>('input[name="email"]');
    try {
        sessionStorage.setItem(CARRIED_EMAIL, input?.value ?? '');
    } catch {
        // Storage is off: the address is typed again.
    }
}

export function ForgotPasswordForm({
    turnstileSitekey,
}: {
    /** Cloudflare Turnstile site key (serverConfig); empty hides the widget. */
    turnstileSitekey?: string;
} = {}) {
    const t = useT();
    const r = useCommonRules();
    const f = useAuthForm(forgotPasswordAction, { email: r.email });
    const [retry, setRetry] = useState<unknown>(null);
    // Not in the address bar: an e-mail address does not belong in logs.
    useEffect(() => {
        const input = document.querySelector<HTMLInputElement>(
            'form input[name="email"]',
        );
        try {
            const email = sessionStorage.getItem(CARRIED_EMAIL);
            sessionStorage.removeItem(CARRIED_EMAIL);
            if (input && !input.value && email) input.value = email;
        } catch {
            // Storage is off.
        }
    }, []);
    if (f.state?.ok && retry !== f.state) {
        return (
            <div className="flex flex-col items-start gap-5">
                <FormAlert tone="success">
                    <MailCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                        <strong className="block font-semibold">
                            {t('auth.forgot.sentTitle')}
                        </strong>
                        {t('auth.forgot.sentBody', {
                            email: f.state.data.email,
                        })}
                    </span>
                </FormAlert>
                <Button
                    type="button"
                    variant="outline"
                    className="h-11 w-full rounded-xl text-[15px]"
                    onClick={() => setRetry(f.state)}
                >
                    {t('auth.forgot.tryAgain')}
                </Button>
            </div>
        );
    }
    return (
        <form {...f.formProps} className="flex flex-col gap-5">
            <ServerAlert state={f.answer} />
            <AuthField
                label={t('auth.email')}
                name="email"
                defaultValue={f.values.email}
                type="email"
                inputMode="email"
                autoComplete="username email"
                autoCapitalize="none"
                spellCheck={false}
                required
                autoFocus
                error={f.errorFor('email')}
            />
            <Turnstile sitekey={turnstileSitekey} />
            <AuthSubmit>{t('auth.forgot.submit')}</AuthSubmit>
        </form>
    );
}

export function ResetPasswordForm({
    token,
    workspace,
}: {
    token: string;
    workspace?: string;
}) {
    const t = useT();
    const r = useCommonRules();
    const f = useAuthForm(resetPasswordAction, { password: r.newPassword });
    if (
        f.state &&
        !f.state.ok &&
        f.state.code === AUTH_ERROR_CODES.resetTokenInvalid
    ) {
        return <ResetExpired />;
    }
    return (
        <form {...f.formProps} className="flex flex-col gap-5">
            <input type="hidden" name="token" value={token} />
            <WorkspaceField workspace={workspace} />
            <ServerAlert state={f.answer} />
            <PasswordField
                label={t('auth.newPassword')}
                name="password"
                autoComplete="new-password"
                required
                autoFocus
                meter
                hint={t('auth.passwordHint')}
                error={f.errorFor('password')}
            />
            <AuthSubmit>{t('auth.reset.submit')}</AuthSubmit>
        </form>
    );
}

function ResetExpired() {
    const t = useT();
    return (
        <div className="flex flex-col gap-5" role="alert">
            <FormAlert tone="error">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                    <strong className="block font-semibold">
                        {t('auth.reset.expiredTitle')}
                    </strong>
                    {t('auth.reset.expiredBody')}
                </span>
            </FormAlert>
            <Button
                asChild
                className="h-11 w-full rounded-xl text-[15px] font-semibold"
            >
                <Link href="/forgot-password">
                    {t('auth.reset.requestNew')}
                </Link>
            </Button>
        </div>
    );
}

export function SignupForm({
    contactUrl,
    closed = false,
    legal: adminLegal,
    attribution,
    invite,
    plan,
    oauth,
    draft,
    turnstileSitekey,
}: {
    /** An earlier sign-up in this browser (a typo in the address, say). */
    draft?: {
        email: string;
        name: string;
        company_name: string;
        country: string;
    };
    contactUrl: string;
    /** The invitation code of the sign-up link (?invite=), sent with it. */
    invite?: string;
    /** The plan chosen on the website (?plan=), sent with it. */
    plan?: string;
    /** A sign-up that started with GitHub or Google: its verified address. */
    oauth?: { email: string; name: string };
    /** The platform setting signup_enabled is off. */
    closed?: boolean;
    /** The legal pages the platform admin set (capabilities). */
    legal?: { privacy: string; terms: string; kvkk?: string };
    /** How the person reached the sign-up (lib/attribution.ts), sent with it. */
    attribution?: SignupAttribution;
    /** Cloudflare Turnstile site key (serverConfig); empty hides the widget. */
    turnstileSitekey?: string;
}) {
    const t = useT();
    const locale = useLocale();
    const legal = adminLegal
        ? {
              privacy: localizedSiteLink(adminLegal.privacy, locale),
              terms: localizedSiteLink(adminLegal.terms, locale),
              kvkk: adminLegal.kvkk
                  ? localizedSiteLink(adminLegal.kvkk, locale)
                  : undefined,
          }
        : legalLinks(locale);
    const r = useCommonRules();
    const f = useAuthForm(signupAction, {
        name: r.required,
        email: r.email,
        password: r.newPassword,
        company_name: r.required,
        country: r.required,
        accept_terms: (_v, form) =>
            form.get('accept_terms') === 'on'
                ? undefined
                : t('auth.validation.terms'),
    });
    const [name, setName] = useState(oauth?.name ?? draft?.name ?? '');
    const [email, setEmail] = useState(oauth?.email ?? draft?.email ?? '');
    const [company, setCompany] = useState(
        f.values.company_name ?? draft?.company_name ?? '',
    );
    const [country, setCountry] = useState(
        f.values.country ?? draft?.country ?? '',
    );
    const countries = useMemo(() => countryOptions(locale), [locale]);
    const [timezone, setTimezone] = useState('');
    // Suggested from the browser's time zone and languages; the person
    // confirms it (the field is required).
    useEffect(() => {
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
        // eslint-disable-next-line react-hooks/set-state-in-effect -- known in the browser only
        setTimezone(zone);
        if (country) return;
        const suggested = suggestRegion(navigator.languages ?? [], zone);
        if (suggested) setCountry(suggested);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the form opens
    }, []);

    if (
        closed ||
        (f.state &&
            !f.state.ok &&
            f.state.code === AUTH_ERROR_CODES.signupDisabled)
    ) {
        return (
            <div className="flex flex-col gap-5">
                <FormAlert tone="info">
                    <ShieldCheck
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden
                    />
                    <span>
                        <strong className="block font-semibold">
                            {t('auth.signup.soonTitle')}
                        </strong>
                        {t('auth.signup.soonBody')}
                    </span>
                </FormAlert>
                <Button
                    asChild
                    className="h-11 w-full rounded-xl text-[15px] font-semibold"
                >
                    <a href={contactUrl}>{t('auth.signup.soonContact')}</a>
                </Button>
                <Button
                    asChild
                    variant="outline"
                    className="h-11 w-full rounded-xl text-[15px]"
                >
                    <Link href="/login">
                        <ArrowLeft aria-hidden />
                        {t('auth.signup.soonBack')}
                    </Link>
                </Button>
            </div>
        );
    }

    // The address has an account: one message, with the ways on.
    const taken =
        f.answer &&
        !f.answer.ok &&
        f.answer.code === AUTH_ERROR_CODES.emailTaken
            ? f.answer.message
            : null;
    const termsError = f.errorFor('accept_terms');
    const labels = {
        name: t('auth.signup.name'),
        email: t('auth.signup.email'),
        password: t('auth.signup.password'),
        company_name: t('auth.signup.company'),
        country: t('auth.signup.country'),
        accept_terms: t('auth.signup.termsField'),
    };
    const countryError = f.errorFor('country');
    const kvkk = legalLinksFor(country || null, legal).find(
        (l) => l.kind === 'kvkk',
    );
    const [termsBefore, termsMid, termsAfter] = splitTerms(
        t('auth.signup.terms'),
    );

    return (
        <form {...f.formProps} className="flex flex-col gap-5">
            {attribution && (
                <input
                    type="hidden"
                    name="attribution"
                    value={JSON.stringify(attribution)}
                />
            )}
            <input type="hidden" name="timezone" value={timezone} />
            {invite && (
                <input type="hidden" name="referral_code" value={invite} />
            )}
            {plan && <input type="hidden" name="plan" value={plan} />}
            <ErrorSummary
                title={t('auth.validation.summary', {
                    count: Object.values(f.summaryErrors).filter(Boolean)
                        .length,
                })}
                errors={taken ? {} : f.summaryErrors}
                labels={labels}
                summaryRef={f.summaryRef}
            />
            {taken ? (
                <FormAlert>
                    <AlertCircle
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden
                    />
                    <span>
                        {taken}{' '}
                        <Link
                            href="/login"
                            className="font-medium text-primary underline underline-offset-2"
                        >
                            {t('auth.signup.signin')}
                        </Link>
                        {' · '}
                        <Link
                            href="/forgot-password"
                            className="font-medium text-primary underline underline-offset-2"
                        >
                            {t('auth.login.forgot')}
                        </Link>
                    </span>
                </FormAlert>
            ) : (
                <ServerAlert state={f.answer} />
            )}
            <AuthField
                label={labels.name}
                name="name"
                defaultValue={f.values.name ?? oauth?.name ?? draft?.name}
                autoComplete="name"
                required
                maxLength={120}
                autoFocus
                onChange={(e) => setName(e.target.value)}
                error={f.errorFor('name')}
            />
            <AuthField
                label={labels.email}
                name="email"
                defaultValue={f.values.email ?? oauth?.email ?? draft?.email}
                readOnly={!!oauth}
                type="email"
                inputMode="email"
                autoComplete="username email"
                autoCapitalize="none"
                spellCheck={false}
                required
                hint={t('auth.signup.emailHint')}
                onChange={(e) => setEmail(e.target.value)}
                error={f.errorFor('email')}
            />
            <PasswordField
                label={labels.password}
                name="password"
                autoComplete="new-password"
                required
                meter
                personal={[name, email, company]}
                hint={t('auth.passwordHint')}
                error={f.errorFor('password')}
            />
            <AuthField
                label={labels.company_name}
                name="company_name"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder={t('auth.signup.companyPlaceholder')}
                autoComplete="organization"
                required
                maxLength={120}
                error={f.errorFor('company_name')}
            />
            <Field
                data-invalid={countryError ? true : undefined}
                className="gap-2"
            >
                <FieldLabel
                    htmlFor="field-country"
                    className="text-sm font-medium"
                >
                    {labels.country}
                </FieldLabel>
                <Combobox
                    id="field-country"
                    name="country"
                    options={countries}
                    value={country}
                    onValueChange={setCountry}
                    placeholder={t('auth.signup.countryPlaceholder')}
                    searchPlaceholder={t('common.searchPlaceholder')}
                    emptyText={t('common.noResults')}
                    aria-label={labels.country}
                    className="h-11 w-full rounded-xl"
                />
                {countryError ? (
                    <p className="text-sm text-destructive">{countryError}</p>
                ) : (
                    <FieldDescription className="text-xs">
                        {country
                            ? country === TURKEY
                                ? t('auth.signup.countryBillingTry')
                                : t('auth.signup.countryBillingUsd')
                            : t('auth.signup.countryHint')}
                    </FieldDescription>
                )}
            </Field>
            <div className="flex flex-col gap-1.5">
                <div className="flex items-start gap-3">
                    <Checkbox
                        id="field-accept_terms"
                        // Remounted with the tick kept: React resets a form
                        // after its action.
                        key={String(f.values.accept_terms === 'on')}
                        name="accept_terms"
                        aria-invalid={termsError ? true : undefined}
                        aria-describedby={
                            termsError ? 'field-accept_terms-error' : undefined
                        }
                        defaultChecked={f.values.accept_terms === 'on'}
                        className="mt-0.5 size-[18px] rounded-[5px]"
                    />
                    <Label
                        htmlFor="field-accept_terms"
                        className="block text-sm leading-relaxed font-normal text-muted-foreground"
                    >
                        {termsBefore}
                        <a
                            href={legal.terms}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-primary underline underline-offset-2"
                        >
                            {t('auth.signup.termsLink')}
                        </a>
                        {termsMid}
                        <a
                            href={legal.privacy}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-primary underline underline-offset-2"
                        >
                            {t('auth.signup.privacyLink')}
                        </a>
                        {termsAfter}
                    </Label>
                </div>
                {kvkk && (
                    <p className="pl-[30px] text-sm text-muted-foreground">
                        <a
                            href={kvkk.href}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-primary underline underline-offset-2"
                        >
                            {t('auth.signup.kvkkLink')}
                        </a>
                    </p>
                )}
                {termsError && (
                    <p
                        id="field-accept_terms-error"
                        className="flex items-center gap-1.5 pl-[30px] text-sm text-destructive"
                    >
                        {termsError}
                    </p>
                )}
            </div>
            <Turnstile sitekey={turnstileSitekey} />
            <AuthSubmit>{t('auth.signup.submit')}</AuthSubmit>
        </form>
    );
}

/** "I accept the {terms} and the {privacy}." → text around the two links. */
function splitTerms(s: string): [string, string, string] {
    const a = s.indexOf('{terms}');
    const b = s.indexOf('{privacy}');
    if (a < 0 || b < 0 || b < a) return [s + ' ', ' ', ''];
    return [s.slice(0, a), s.slice(a + 7, b), s.slice(b + 9)];
}

/** Seconds left until `state` allows another send. */
function useCooldown(state: ResendState | null, initial: number) {
    const [now, setNow] = useState(() => Date.now());
    const [start] = useState(() => Date.now());
    const until = state
        ? state.at + state.cooldown * 1000
        : start + initial * 1000;
    const left = Math.max(0, Math.ceil((until - now) / 1000));
    useEffect(() => {
        if (left <= 0) return;
        const id = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(id);
    }, [left]);
    return left;
}

export function ResendVerificationForm({
    email,
    initialCooldown = 30,
}: {
    email: string | null;
    initialCooldown?: number;
}) {
    const t = useT();
    const [state, action] = useActionState(resendVerificationAction, null);
    const left = useCooldown(state, email ? initialCooldown : 0);
    return (
        <form action={action} className="flex flex-col gap-4">
            {state?.status === 'sent' && (
                <FormAlert tone="success">
                    <CheckCircle2
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden
                    />
                    <span>{t('auth.verifyEmail.resent')}</span>
                </FormAlert>
            )}
            {state?.status === 'error' && state.message && (
                <FormAlert>
                    <AlertCircle
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden
                    />
                    <span>{state.message}</span>
                </FormAlert>
            )}
            {email ? (
                <input type="hidden" name="email" value={email} />
            ) : (
                <AuthField
                    label={t('auth.verifyEmail.emailLabel')}
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    required
                />
            )}
            <ResendButton left={left} />
        </form>
    );
}

function ResendButton({ left }: { left: number }) {
    const t = useT();
    return (
        <div className="flex flex-col gap-1">
            <AuthSubmitWhen disabled={left > 0} variant="outline">
                {left > 0
                    ? t('auth.verifyEmail.resendIn', { seconds: left })
                    : t('auth.verifyEmail.resend')}
            </AuthSubmitWhen>
        </div>
    );
}

/** AuthSubmit that can also be held back (a cooldown). */
function AuthSubmitWhen({
    disabled,
    variant,
    children,
}: {
    disabled: boolean;
    variant?: React.ComponentProps<typeof Button>['variant'];
    children: React.ReactNode;
}) {
    if (!disabled) return <AuthSubmit variant={variant}>{children}</AuthSubmit>;
    return (
        <Button
            type="submit"
            variant={variant}
            disabled
            className="h-11 w-full rounded-xl text-[15px] font-semibold tabular-nums"
        >
            {children}
        </Button>
    );
}

/**
 * Confirms the address from the e-mailed link. It runs on its own once
 * the page has loaded (link scanners that only fetch the page do not use
 * the token up); without JavaScript the button does the same.
 */
export function VerifyEmail({
    token,
    email,
}: {
    token: string;
    /** Known when the sign-up was in this browser. */
    email: string | null;
}) {
    const t = useT();
    const [state, action, pending] = useActionState(verifyEmailAction, null);
    const ran = useRef(false);
    useEffect(() => {
        if (ran.current || !token) return;
        ran.current = true;
        const data = new FormData();
        data.set('token', token);
        startTransition(() => action(data));
    }, [action, token]);

    if (!state) {
        return (
            <AuthCard icon={MailCheck} title={t('auth.verifyEmail.metaTitle')}>
                <form
                    action={action}
                    className="flex flex-col items-center gap-4 py-2"
                >
                    <input type="hidden" name="token" value={token} />
                    <Spinner className="size-6 text-primary" />
                    <noscript>
                        <Button
                            type="submit"
                            className="h-11 w-full rounded-xl"
                        >
                            {t('auth.verifyEmail.metaTitle')}
                        </Button>
                    </noscript>
                    {pending && <span className="sr-only">…</span>}
                </form>
            </AuthCard>
        );
    }
    return <VerifyEmailResult state={state} email={email} />;
}

function VerifyEmailResult({
    state,
    email,
}: {
    email: string | null;
    state: NonNullable<Parameters<typeof verifyEmailAction>[0]>;
}) {
    const t = useT();
    // The page changed under the reader: its new heading is read out.
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => ref.current?.focus(), []);
    if (state.status === 'verified' || state.status === 'already') {
        const verified = state.status === 'verified';
        const button = 'h-11 w-full rounded-xl text-[15px] font-semibold';
        return (
            <div ref={ref} tabIndex={-1} className="outline-none">
                <AuthCard
                    icon={CheckCircle2}
                    title={
                        verified
                            ? t('auth.verifyEmail.successTitle')
                            : t('auth.verifyEmail.alreadyTitle')
                    }
                    description={
                        verified
                            ? state.workspace
                                ? t('auth.verifyEmail.successBody', {
                                      workspace: state.workspace,
                                  })
                                : t('auth.verifyEmail.successBodyGeneric')
                            : t('auth.verifyEmail.alreadyBody')
                    }
                >
                    <Button asChild className={button}>
                        {verified ? (
                            <a href={state.loginUrl}>
                                {t('auth.verifyEmail.continue')}
                            </a>
                        ) : (
                            <Link href="/login">
                                {t('auth.verifyEmail.continue')}
                            </Link>
                        )}
                    </Button>
                </AuthCard>
            </div>
        );
    }
    const expired = state.status === 'expired';
    return (
        <div ref={ref} tabIndex={-1} className="outline-none">
            <AuthCard
                icon={AlertCircle}
                tone="warning"
                title={
                    expired
                        ? t('auth.verifyEmail.expiredTitle')
                        : t('auth.verifyEmail.invalidTitle')
                }
                description={
                    state.status === 'error' && state.message
                        ? state.message
                        : expired
                          ? t('auth.verifyEmail.expiredBody')
                          : t('auth.verifyEmail.invalidBody')
                }
            >
                <ResendVerificationForm email={email} initialCooldown={0} />
            </AuthCard>
        </div>
    );
}

/** Confirms a new e-mail address from the e-mailed link (on request). */
export function ConfirmEmailForm({
    token,
    workspace,
}: {
    token: string;
    workspace?: string;
}) {
    const t = useT();
    const [state, action] = useActionState(confirmEmailChangeAction, null);
    if (state?.status === 'changed') {
        return (
            <div className="flex flex-col gap-5">
                <FormAlert tone="success">
                    <CheckCircle2
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden
                    />
                    <span>
                        <strong className="block font-semibold">
                            {t('auth.confirmEmail.successTitle')}
                        </strong>
                        {t('auth.confirmEmail.successBody')}
                    </span>
                </FormAlert>
                <Button
                    asChild
                    className="h-11 w-full rounded-xl text-[15px] font-semibold"
                >
                    <Link href="/login">{t('auth.confirmEmail.continue')}</Link>
                </Button>
            </div>
        );
    }
    return (
        <form action={action} className="flex flex-col gap-5">
            <input type="hidden" name="token" value={token} />
            <WorkspaceField workspace={workspace} />
            {state?.status === 'invalid' && (
                <FormAlert>
                    <AlertCircle
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden
                    />
                    <span>
                        <strong className="block font-semibold">
                            {t('auth.confirmEmail.invalidTitle')}
                        </strong>
                        {state.message || t('auth.confirmEmail.invalidBody')}
                    </span>
                </FormAlert>
            )}
            <AuthSubmit>{t('auth.confirmEmail.submit')}</AuthSubmit>
        </form>
    );
}
