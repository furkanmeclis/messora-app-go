'use client';

import { useRouter } from 'next/navigation';
import { ShieldCheck, Store, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { GATE_TEXT_VERSION, gateChoices, gateText } from '@/lib/iys';
import type { Schemas } from '@/lib/types';
import { recordIysGateChoiceAction } from './actions';

type PreflightIys = Schemas['CampaignPreflightIys'];

/**
 * The İYS dialog: the platform requires İYS (or recorded consent) for
 * marketing to +90 numbers. Two ways on — install the free extension, or
 * send only to people who consented — and never "send anyway". The
 * choice is recorded with the text version shown.
 */
export function IysGate({
    open,
    onOpenChange,
    campaignId,
    preflight,
    canInstall,
    onConsentedOnly,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    campaignId: string | null;
    preflight: PreflightIys | undefined;
    canInstall: boolean;
    onConsentedOnly: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const { number: fmt } = useNumbers();
    const version = preflight?.text_version ?? GATE_TEXT_VERSION;
    const text = gateText(
        locale,
        {
            inScope: preflight?.in_scope ?? 0,
            unconsented: preflight?.unconsented ?? 0,
        },
        version,
        fmt,
    );
    const choices = preflight
        ? gateChoices(preflight)
        : (['install', 'consented_only'] as const);
    const record = (choice: 'install' | 'consented_only' | 'dismissed') =>
        recordIysGateChoiceAction({
            ...(campaignId ? { campaign_id: campaignId } : {}),
            choice,
            text_version: version,
            ...(preflight ? { unconsented: preflight.unconsented } : {}),
        });

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                if (!o) void record('dismissed');
                onOpenChange(o);
            }}
        >
            <DialogContent data-testid="iys-gate" data-version={version}>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <ShieldCheck className="size-5" />
                        {text.title}
                    </DialogTitle>
                    <DialogDescription>{text.body}</DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    {choices.includes('install') && (
                        <div className="rounded-lg border p-3">
                            <p className="text-sm text-muted-foreground">
                                {text.installHint}
                            </p>
                            <Button
                                type="button"
                                className="mt-2"
                                disabled={!canInstall}
                                data-testid="iys-gate-install"
                                onClick={async () => {
                                    await record('install');
                                    onOpenChange(false);
                                    router.push('/market/iys');
                                }}
                            >
                                <Store /> {text.install}
                            </Button>
                        </div>
                    )}
                    {choices.includes('consented_only') && (
                        <div className="rounded-lg border p-3">
                            <p className="text-sm text-muted-foreground">
                                {text.consentedOnlyHint}
                            </p>
                            <Button
                                type="button"
                                variant="outline"
                                className="mt-2"
                                data-testid="iys-gate-consented-only"
                                onClick={async () => {
                                    await record('consented_only');
                                    onConsentedOnly();
                                    onOpenChange(false);
                                }}
                            >
                                <UsersRound /> {text.consentedOnly}
                            </Button>
                        </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                        {text.responsibility}
                    </p>
                </div>
                <DialogFooter>
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                            void record('dismissed');
                            onOpenChange(false);
                        }}
                    >
                        {t('iys.gate.later')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
