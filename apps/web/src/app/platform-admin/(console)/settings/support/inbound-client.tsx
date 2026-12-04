'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, KeyRound, Mail, Plus, Save, Trash2 } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { RichTextEditor } from '@/components/editor';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale, localeNames } from '@/i18n/config';
import {
    categoryName,
    languageFor,
    PRIORITIES,
    type SupportLocale,
} from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { CopyField } from '../../copy-field';
import { LanguageSwitch } from './language-switch';
import {
    previewSignatureAction,
    saveInboundSecretsAction,
    saveSupportSettingsAction,
} from '../../../support-actions';

type Settings = Schemas['SupportSettings'];

function Card({
    title,
    hint,
    icon,
    children,
    testId,
}: {
    title: string;
    hint?: string;
    icon: React.ReactNode;
    children: React.ReactNode;
    testId?: string;
}) {
    return (
        <section
            className="grid gap-4 rounded-xl border bg-card p-5"
            data-testid={testId}
        >
            <div>
                <h2 className="flex items-center gap-2 text-sm font-medium [&_svg]:size-4">
                    {icon}
                    {title}
                </h2>
                {hint && (
                    <p className="text-xs text-muted-foreground">{hint}</p>
                )}
            </div>
            {children}
        </section>
    );
}

/** Saves one part of the support settings over the latest document. */
function useSaveSettings(settings: Settings) {
    const router = useRouter();
    const [pending, start] = useTransition();
    const save = (change: Partial<Settings>, after?: () => void) =>
        start(async () => {
            if (
                notify(
                    await saveSupportSettingsAction({ ...settings, ...change }),
                )
            ) {
                after?.();
                router.refresh();
            }
        });
    return { pending, save };
}

/**
 * Inbound e-mail: Resend's webhook address and secrets, the
 * addresses and their categories, the abuse limits and the latest mail.
 */
export function InboundEmail({
    settings,
    status,
}: {
    settings: Settings;
    status: Schemas['SupportInboundStatus'];
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [inb, setInb] = useState(settings.inbound);
    const [secret, setSecret] = useState('');
    const [apiKey, setApiKey] = useState('');
    const [savingSecrets, startSecrets] = useTransition();
    const { pending, save } = useSaveSettings(settings);
    const cat = (key: string) => {
        const c = settings.categories.find((x) => x.key === key);
        return c ? categoryName(c, locale) : key;
    };
    const saveSecrets = (body: Schemas['SupportInboundSecrets']) =>
        startSecrets(async () => {
            if (notify(await saveInboundSecretsAction(body))) {
                setSecret('');
                setApiKey('');
                router.refresh();
            }
        });
    const setAddr = (
        i: number,
        change: Partial<Schemas['SupportInboundAddress']>,
    ) =>
        setInb((p) => ({
            ...p,
            addresses: p.addresses.map((a, j) =>
                j === i ? { ...a, ...change } : a,
            ),
        }));
    const state = (set: boolean) => (
        <Badge variant={set ? 'secondary' : 'outline'}>
            {set
                ? t('support.admin.inbound.set')
                : t('support.admin.inbound.missing')}
        </Badge>
    );
    return (
        <Card
            title={t('support.admin.inbound.title')}
            hint={t('support.admin.inbound.description')}
            icon={<Mail />}
            testId="support-inbound"
        >
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <Label className="grid gap-1 font-normal">
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.inbound.webhookUrl')}
                    </span>
                    <CopyField
                        value={status.webhook_url}
                        testId="inbound-webhook-url"
                    />
                </Label>
                <div className="grid gap-1">
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.inbound.events')}
                    </span>
                    <code className="rounded-md border px-2 py-1.5 font-mono text-xs">
                        {status.events.join(', ')}
                    </code>
                </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
                <Label className="grid gap-1 font-normal">
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {t('support.admin.inbound.secret')}
                        {state(status.signing_secret_set)}
                    </span>
                    <Input
                        type="password"
                        autoComplete="off"
                        value={secret}
                        placeholder="whsec_…"
                        onChange={(e) => setSecret(e.target.value)}
                        data-testid="inbound-secret"
                    />
                </Label>
                <Label className="grid gap-1 font-normal">
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {t('support.admin.inbound.apiKey')}
                        <Badge variant="outline">
                            {t(
                                `support.admin.inbound.apiKeySource.${status.api_key_source}`,
                            )}
                        </Badge>
                    </span>
                    <Input
                        type="password"
                        autoComplete="off"
                        value={apiKey}
                        placeholder="re_…"
                        onChange={(e) => setApiKey(e.target.value)}
                        data-testid="inbound-api-key"
                    />
                </Label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <Button
                    size="sm"
                    disabled={
                        savingSecrets || (!secret.trim() && !apiKey.trim())
                    }
                    onClick={() =>
                        saveSecrets({
                            ...(secret.trim()
                                ? { signing_secret: secret.trim() }
                                : {}),
                            ...(apiKey.trim()
                                ? { api_key: apiKey.trim() }
                                : {}),
                        })
                    }
                    data-testid="inbound-save-secrets"
                >
                    {savingSecrets ? <Spinner /> : <KeyRound />}
                    {t('support.admin.inbound.saveSecrets')}
                </Button>
                {status.api_key_source === 'settings' && (
                    <Button
                        size="sm"
                        variant="ghost"
                        disabled={savingSecrets}
                        onClick={() => saveSecrets({ api_key: '' })}
                    >
                        {t('support.admin.inbound.remove')} · re_…
                    </Button>
                )}
                <span className="text-xs text-muted-foreground">
                    {t('support.admin.inbound.keepHint')}
                </span>
            </div>

            <Label className="flex items-center gap-2 font-normal">
                <Checkbox
                    checked={inb.enabled}
                    onCheckedChange={(v) =>
                        setInb((p) => ({ ...p, enabled: v === true }))
                    }
                />
                {t('support.admin.inbound.enabled')}
            </Label>
            <div className="grid gap-2">
                <span className="text-xs text-muted-foreground">
                    {t('support.admin.inbound.addresses')}
                </span>
                {inb.addresses.map((a, i) => (
                    <div
                        key={i}
                        className="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_8rem_auto]"
                        data-testid="inbound-address"
                    >
                        <div className="flex items-center gap-1">
                            <Input
                                value={a.local_part}
                                className="font-mono"
                                aria-label={t(
                                    'support.admin.inbound.localPart',
                                )}
                                onChange={(e) =>
                                    setAddr(i, {
                                        local_part:
                                            e.target.value.toLowerCase(),
                                    })
                                }
                            />
                            <span className="shrink-0 font-mono text-xs text-muted-foreground">
                                @{status.domain}
                            </span>
                        </div>
                        <Select
                            value={a.category}
                            onValueChange={(v) => setAddr(i, { category: v })}
                        >
                            <SelectTrigger size="sm">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {settings.categories.map((c) => (
                                    <SelectItem key={c.key} value={c.key}>
                                        {cat(c.key)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select
                            value={a.priority}
                            onValueChange={(v) =>
                                setAddr(i, {
                                    priority: v as Schemas['SupportPriority'],
                                })
                            }
                        >
                            <SelectTrigger size="sm">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {PRIORITIES.map((p) => (
                                    <SelectItem key={p} value={p}>
                                        {t(`support.priority.${p}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button
                            size="icon"
                            variant="ghost"
                            aria-label={t('support.admin.inbound.remove')}
                            onClick={() =>
                                setInb((p) => ({
                                    ...p,
                                    addresses: p.addresses.filter(
                                        (_, j) => j !== i,
                                    ),
                                }))
                            }
                        >
                            <Trash2 />
                        </Button>
                    </div>
                ))}
                <div>
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                            setInb((p) => ({
                                ...p,
                                addresses: [
                                    ...p.addresses,
                                    {
                                        local_part: '',
                                        category: p.default_category,
                                        priority: 'normal',
                                    },
                                ],
                            }))
                        }
                    >
                        <Plus />
                        {t('support.admin.inbound.addAddress')}
                    </Button>
                </div>
            </div>
            <div className="flex flex-wrap gap-4">
                <Label className="grid gap-1 font-normal">
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.inbound.defaultCategory')}
                    </span>
                    <Select
                        value={inb.default_category}
                        onValueChange={(v) =>
                            setInb((p) => ({ ...p, default_category: v }))
                        }
                    >
                        <SelectTrigger size="sm" className="w-44">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {settings.categories.map((c) => (
                                <SelectItem key={c.key} value={c.key}>
                                    {cat(c.key)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Label>
                <Label className="grid gap-1 font-normal">
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.inbound.rateLimit')}
                    </span>
                    <NumberField
                        min={1}
                        max={1000}
                        value={inb.rate_limit_per_hour}
                        className="w-28"
                        onValueChange={(v) =>
                            setInb((p) => ({
                                ...p,
                                rate_limit_per_hour: v ?? 10,
                            }))
                        }
                    />
                </Label>
                <Label className="grid gap-1 font-normal">
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.inbound.maxMb')}
                    </span>
                    <NumberField
                        min={1}
                        max={40}
                        value={Math.round(inb.max_total_bytes / 1024 / 1024)}
                        className="w-28"
                        onValueChange={(v) =>
                            setInb((p) => ({
                                ...p,
                                max_total_bytes: (v ?? 25) * 1024 * 1024,
                            }))
                        }
                    />
                </Label>
            </div>
            <Label className="flex items-center gap-2 font-normal">
                <Checkbox
                    checked={inb.drop_failed_auth}
                    onCheckedChange={(v) =>
                        setInb((p) => ({ ...p, drop_failed_auth: v === true }))
                    }
                />
                {t('support.admin.inbound.dropFailedAuth')}
            </Label>
            <Label className="flex items-center gap-2 font-normal">
                <Checkbox
                    checked={inb.acknowledge}
                    onCheckedChange={(v) =>
                        setInb((p) => ({ ...p, acknowledge: v === true }))
                    }
                />
                {t('support.admin.inbound.acknowledge')}
            </Label>
            <div>
                <Button
                    size="sm"
                    disabled={pending}
                    onClick={() => save({ inbound: inb })}
                    data-testid="inbound-save"
                >
                    {pending ? <Spinner /> : <Save />}
                    {t('support.admin.inbound.save')}
                </Button>
            </div>

            <div className="grid gap-2">
                <span className="text-xs font-medium">
                    {t('support.admin.inbound.recent')}
                </span>
                {status.recent.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                        {t('support.admin.inbound.recentEmpty')}
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table
                            className="w-full text-xs"
                            data-testid="inbound-recent"
                        >
                            <thead className="text-left text-muted-foreground">
                                <tr>
                                    <th className="py-1 pr-3 font-normal">
                                        {t(
                                            'support.admin.inbound.columns.received',
                                        )}
                                    </th>
                                    <th className="py-1 pr-3 font-normal">
                                        {t(
                                            'support.admin.inbound.columns.from',
                                        )}
                                    </th>
                                    <th className="py-1 pr-3 font-normal">
                                        {t('support.admin.inbound.columns.to')}
                                    </th>
                                    <th className="py-1 pr-3 font-normal">
                                        {t(
                                            'support.admin.inbound.columns.subject',
                                        )}
                                    </th>
                                    <th className="py-1 font-normal">
                                        {t(
                                            'support.admin.inbound.columns.status',
                                        )}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {status.recent.map((r) => (
                                    <tr
                                        key={r.email_id}
                                        className="border-t align-top"
                                    >
                                        <td className="py-1 pr-3 whitespace-nowrap">
                                            {fmt(r.received_at)}
                                        </td>
                                        <td className="py-1 pr-3 break-all">
                                            {r.from}
                                        </td>
                                        <td className="py-1 pr-3 font-mono">
                                            {r.to}
                                        </td>
                                        <td className="py-1 pr-3">
                                            {r.ticket_id ? (
                                                <a
                                                    className="hover:underline"
                                                    href={`/tickets/${r.ticket_id}`}
                                                >
                                                    {r.subject}
                                                </a>
                                            ) : (
                                                r.subject
                                            )}
                                        </td>
                                        <td className="py-1">
                                            <Badge
                                                variant={
                                                    r.status === 'failed'
                                                        ? 'destructive'
                                                        : r.status === 'dropped'
                                                          ? 'outline'
                                                          : 'secondary'
                                                }
                                            >
                                                {t(
                                                    `support.admin.inbound.status.${r.status}`,
                                                )}
                                            </Badge>
                                            {r.reason && (
                                                <div className="text-muted-foreground">
                                                    {r.reason}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </Card>
    );
}

/**
 * The support team's e-mail signature in the panel's six languages (rich
 * text, stored as Markdown), edited one at a time, with a preview of a reply
 * e-mail that carries it.
 */
export function Signature({ settings }: { settings: Settings }) {
    const t = useT();
    const own = useLocale();
    const names = new Intl.DisplayNames([intlLocale(own)], {
        type: 'language',
    });
    const [sig, setSig] = useState(settings.signature);
    const [locale, setLocale] = useState<SupportLocale>(own);
    const { pending, save } = useSaveSettings(settings);
    const [preview, setPreview] = useState<{
        locale: SupportLocale;
        html: string;
    } | null>(null);
    const [previewing, startPreview] = useTransition();
    // What a reader of the chosen language gets while its own is empty.
    const used = languageFor(sig, locale);
    const show = () =>
        startPreview(async () => {
            const r = await previewSignatureAction({
                locale,
                signature: (used && sig[used]) ?? '',
            });
            if (r.ok) setPreview({ locale, html: r.data.html });
            else notify(r);
        });
    return (
        <Card
            title={t('support.admin.signature.title')}
            hint={t('support.admin.signature.hint')}
            icon={<Mail />}
            testId="support-signature"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <LanguageSwitch
                    value={locale}
                    onValueChange={setLocale}
                    filled={(l) => !!sig[l]?.trim()}
                    label={t('support.admin.signature.language')}
                    testId="signature-language"
                />
                <Button
                    size="sm"
                    variant="ghost"
                    disabled={previewing}
                    onClick={show}
                    data-testid={`signature-preview-${locale}`}
                >
                    {previewing ? <Spinner /> : <Eye />}
                    {t('support.admin.signature.preview')}
                </Button>
            </div>
            <RichTextEditor
                key={locale}
                value={sig[locale] ?? ''}
                onChange={(md) => setSig((p) => ({ ...p, [locale]: md }))}
                ariaLabel={`${t('support.admin.signature.title')}: ${localeNames[locale]}`}
                allowImages
                variant="compact"
                maxLength={4000}
                minHeight={120}
                testId={`signature-${locale}-input`}
            />
            {used !== locale && (
                <p
                    className="text-xs text-muted-foreground"
                    data-testid="signature-fallback"
                >
                    {used
                        ? t('support.admin.signature.fallback', {
                              language: names.of(locale) ?? locale,
                              used: names.of(used) ?? used,
                          })
                        : t('support.admin.signature.none')}
                </p>
            )}
            <div>
                <Button
                    size="sm"
                    disabled={pending}
                    onClick={() => save({ signature: sig })}
                    data-testid="signature-save"
                >
                    {pending ? <Spinner /> : <Save />}
                    {t('support.admin.signature.save')}
                </Button>
            </div>
            <Dialog
                open={!!preview}
                onOpenChange={(o) => !o && setPreview(null)}
            >
                <DialogContent className="sm:max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>
                            {t('support.admin.signature.previewTitle')} ·{' '}
                            {preview && localeNames[preview.locale]}
                        </DialogTitle>
                    </DialogHeader>
                    <iframe
                        title={t('support.admin.signature.previewTitle')}
                        sandbox=""
                        srcDoc={preview?.html ?? ''}
                        className="h-[65vh] w-full rounded-md border bg-white"
                        data-testid="signature-preview-frame"
                    />
                </DialogContent>
            </Dialog>
        </Card>
    );
}
