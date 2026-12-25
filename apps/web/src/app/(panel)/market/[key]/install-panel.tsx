'use client';

import { useState, useTransition } from 'react';
import { CheckCircle2, Download, Info, Languages } from 'lucide-react';
import { notify } from '@/components/notify';
import { useFormatDate } from '@/components/display-preferences';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import { isLocale, localeNames, locales, type Locale } from '@/i18n/config';
import { needsRestore } from '@/lib/market';
import type { Schemas } from '@/lib/types';
import { installExtensionAction } from '../actions';
import { InstalledItems } from '../items';
import { RestoreButton } from '../restore-button';
import { UninstallButton } from '../uninstall-button';

/**
 * Install (a dialog with the content language and the required acceptance
 * of the privacy declaration) or, once installed, the created items with
 * their state, restore and the reminder that templates are drafts until
 * submitted to Meta.
 */
export function InstallPanel({
    extensionKey,
    name,
    privacyVersion,
    lang,
    workspaceLanguage,
    installation,
    itemCount,
}: {
    extensionKey: string;
    name: string;
    privacyVersion: number;
    lang: Locale;
    /** The default content language. */
    workspaceLanguage?: string;
    installation: Schemas['InstalledExtension'] | null;
    itemCount: number;
}) {
    const defaultContent: Locale =
        workspaceLanguage && isLocale(workspaceLanguage)
            ? workspaceLanguage
            : lang;
    const [contentLanguage, setContentLanguage] =
        useState<Locale>(defaultContent);
    const t = useT();
    const formatDate = useFormatDate();
    const [open, setOpen] = useState(false);
    const [accepted, setAccepted] = useState(false);
    const [pending, start] = useTransition();
    const [installed, setInstalled] = useState(installation);
    const [fresh, setFresh] = useState(false);

    const install = () =>
        start(async () => {
            const r = await installExtensionAction(
                extensionKey,
                name,
                privacyVersion,
                lang,
                contentLanguage,
            );
            if (notify(r) && r.ok) {
                setInstalled(r.data);
                setFresh(true);
                setOpen(false);
            }
        });

    if (installed) {
        const hasTemplates = installed.items.some(
            (i) => i.kind === 'template_draft' || i.kind === 'automation',
        );
        const stale = needsRestore(installed.items);
        const installedLang = isLocale(installed.language)
            ? localeNames[installed.language]
            : installed.language;
        return (
            <Card data-testid="extension-installation">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <CheckCircle2 className="size-4 text-emerald-600" />
                        {t('market.install.afterTitle')}
                    </CardTitle>
                    <CardDescription>
                        {t('market.version', { version: installed.version })} ·{' '}
                        {t('market.installedOn', {
                            date: formatDate(installed.installed_at),
                        })}{' '}
                        · <Languages className="inline size-3.5" />{' '}
                        {installedLang}
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {hasTemplates && (
                        <p
                            className={
                                fresh
                                    ? 'flex gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 p-3 text-sm text-sky-900 dark:text-sky-200'
                                    : 'flex gap-2 text-sm text-muted-foreground'
                            }
                            data-testid="extension-templates-note"
                        >
                            <Info className="mt-0.5 size-4 shrink-0" />
                            {t(
                                installed.items.some(
                                    (i) => i.kind === 'template_draft',
                                )
                                    ? 'market.install.afterTemplates'
                                    : 'market.install.afterAutomations',
                            )}
                        </p>
                    )}
                    <InstalledItems
                        items={installed.items}
                        restore={{
                            extensionKey,
                            language: installed.language,
                            onRestored: setInstalled,
                        }}
                    />
                    <div className="flex flex-wrap gap-2">
                        <RestoreButton
                            extensionKey={extensionKey}
                            language={installed.language}
                            items={stale}
                            all
                            onRestored={setInstalled}
                        />
                        <UninstallButton
                            extensionKey={extensionKey}
                            name={name}
                            items={installed.items}
                            onRemoved={() => {
                                setInstalled(null);
                                setFresh(false);
                            }}
                        />
                    </div>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>{name}</CardTitle>
                <CardDescription>{t('market.install.intro')}</CardDescription>
            </CardHeader>
            <CardContent>
                <Dialog
                    open={open}
                    onOpenChange={(o) => {
                        setOpen(o);
                        if (!o) {
                            setAccepted(false);
                            setContentLanguage(defaultContent);
                        }
                    }}
                >
                    <DialogTrigger asChild>
                        <Button
                            className="w-full"
                            data-testid="extension-install"
                        >
                            <Download />
                            {t('market.install.button')}
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>
                                {t('market.install.title', { name })}
                            </DialogTitle>
                            <DialogDescription>
                                {t('market.install.intro')}
                            </DialogDescription>
                        </DialogHeader>
                        {itemCount > 0 && (
                            <div className="space-y-1.5">
                                <Label htmlFor="content-language">
                                    {t('market.install.language')}
                                </Label>
                                <Select
                                    value={contentLanguage}
                                    onValueChange={(v) =>
                                        isLocale(v) && setContentLanguage(v)
                                    }
                                >
                                    <SelectTrigger
                                        id="content-language"
                                        className="w-full"
                                        data-testid="extension-content-language"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {locales.map((l) => (
                                            <SelectItem key={l} value={l}>
                                                {localeNames[l]}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <p className="text-xs text-muted-foreground">
                                    {t('market.install.languageHint')}
                                </p>
                            </div>
                        )}
                        <div className="flex items-start gap-3 rounded-lg border p-3">
                            <Checkbox
                                id="accept-privacy"
                                checked={accepted}
                                onCheckedChange={(v) => setAccepted(v === true)}
                                data-testid="extension-accept-privacy"
                            />
                            <Label
                                htmlFor="accept-privacy"
                                className="text-sm leading-5 font-normal"
                            >
                                {t('market.install.accept', {
                                    version: privacyVersion,
                                })}
                            </Label>
                        </div>
                        <DialogFooter>
                            <Button
                                variant="outline"
                                onClick={() => setOpen(false)}
                            >
                                {t('common.cancel')}
                            </Button>
                            <Button
                                onClick={install}
                                disabled={!accepted || pending}
                                data-testid="extension-install-confirm"
                            >
                                {pending && <Spinner />}
                                {t('market.install.confirm')}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </CardContent>
        </Card>
    );
}
