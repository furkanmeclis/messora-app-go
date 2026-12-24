'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    ExternalLink,
    LifeBuoy,
    PauseCircle,
    PlayCircle,
    UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    inviteOwnerAction,
    startSupportAction,
    suspendTenantAction,
    unsuspendTenantAction,
} from '../../../actions';
import { CopyField } from '../../copy-field';

type Tenant = Schemas['PlatformTenantDetail'];

/** The header's actions: the company's panel, support access, suspension. */
export function TenantActions({ tenant }: { tenant: Tenant }) {
    const t = useT();
    return (
        <>
            {tenant.url && tenant.status !== 'suspended' && (
                <Button asChild variant="ghost">
                    <a href={tenant.url} target="_blank" rel="noreferrer">
                        <ExternalLink /> {t('platform.tenant.open')}
                    </a>
                </Button>
            )}
            <Suspension tenant={tenant} />
            <Support tenant={tenant} />
        </>
    );
}

function Suspension({ tenant }: { tenant: Tenant }) {
    const t = useT();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [pending, start] = useTransition();
    const suspended = tenant.status === 'suspended';
    return suspended ? (
        <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
                start(async () => {
                    if (notify(await unsuspendTenantAction(tenant.id)))
                        router.refresh();
                })
            }
        >
            <PlayCircle /> {t('platform.tenant.unsuspend')}
        </Button>
    ) : (
        tenant.status === 'active' && (
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                    <Button variant="destructive">
                        <PauseCircle /> {t('platform.tenant.suspend')}
                    </Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {t('platform.tenant.suspendTitle', {
                                name: tenant.name,
                            })}
                        </DialogTitle>
                        <DialogDescription>
                            {t('platform.tenant.suspendBody')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label htmlFor="suspend-reason">
                            {t('platform.tenant.reason')}
                        </Label>
                        <Textarea
                            id="suspend-reason"
                            value={reason}
                            maxLength={500}
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            variant="destructive"
                            disabled={pending || reason.trim().length < 3}
                            onClick={() =>
                                start(async () => {
                                    if (
                                        notify(
                                            await suspendTenantAction(
                                                tenant.id,
                                                reason.trim(),
                                            ),
                                        )
                                    ) {
                                        setOpen(false);
                                        setReason('');
                                        router.refresh();
                                    }
                                })
                            }
                        >
                            {t('platform.tenant.suspend')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        )
    );
}

/** Invites an owner; the link is shown for sending it another way. */
export function InviteOwner({ tenant }: { tenant: Tenant }) {
    const t = useT();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [email, setEmail] = useState('');
    const [link, setLink] = useState<string | null>(null);
    const [pending, start] = useTransition();
    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (!o) {
                    setEmail('');
                    setLink(null);
                }
            }}
        >
            <DialogTrigger asChild>
                <Button variant="outline" className="w-fit">
                    <UserPlus /> {t('platform.tenant.inviteOwner')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t('platform.tenant.inviteTitle')}
                    </DialogTitle>
                </DialogHeader>
                {link ? (
                    <div className="grid gap-2">
                        <Label>{t('platform.tenants.acceptLink')}</Label>
                        <CopyField value={link} testId="owner-accept-url" />
                        <p className="text-xs text-muted-foreground">
                            {t('platform.tenants.acceptLinkHint')}
                        </p>
                    </div>
                ) : (
                    <form
                        id="invite-owner"
                        className="grid gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            start(async () => {
                                const r = await inviteOwnerAction(
                                    tenant.id,
                                    email.trim(),
                                );
                                if (notify(r)) {
                                    setLink(r.data.accept_url);
                                    router.refresh();
                                }
                            });
                        }}
                    >
                        <Label htmlFor="owner-email">{t('auth.email')}</Label>
                        <Input
                            id="owner-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </form>
                )}
                <DialogFooter>
                    {link ? (
                        <Button onClick={() => setOpen(false)}>
                            {t('common.close')}
                        </Button>
                    ) : (
                        <Button
                            type="submit"
                            form="invite-owner"
                            disabled={pending || !email}
                        >
                            {t('platform.tenant.inviteOwner')}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Opens the company's panel for a limited time, recorded in its audit log. */
function Support({ tenant }: { tenant: Tenant }) {
    const t = useT();
    const router = useRouter();
    const [reason, setReason] = useState('');
    const [minutes, setMinutes] = useState(30);
    const [write, setWrite] = useState(false);
    const [pending, start] = useTransition();
    const [open, setOpen] = useState(false);
    if (tenant.status !== 'active') return null;
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button data-testid="support-access">
                    <LifeBuoy /> {t('company.header.support')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t('platform.tenant.supportTitle')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('platform.tenant.supportBody')}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        // Opened before the await so the browser allows it.
                        const tab = window.open('about:blank', '_blank');
                        start(async () => {
                            const r = await startSupportAction(tenant.id, {
                                reason: reason.trim(),
                                minutes,
                                write,
                            });
                            if (!r.ok) {
                                tab?.close();
                                notify(r);
                                return;
                            }
                            if (tab) tab.location.href = r.data.redirect_url;
                            else window.location.href = r.data.redirect_url;
                            toast.success(t('platform.tenant.supportStarted'));
                            setReason('');
                            setOpen(false);
                            router.refresh();
                        });
                    }}
                >
                    <div className="grid gap-2">
                        <Label htmlFor="support-reason">
                            {t('platform.tenant.supportReason')}
                        </Label>
                        <Textarea
                            id="support-reason"
                            value={reason}
                            maxLength={500}
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="support-minutes">
                            {t('platform.tenant.supportMinutes')}
                        </Label>
                        <NumberField
                            id="support-minutes"
                            min={5}
                            max={240}
                            value={minutes}
                            onValueChange={(v) => setMinutes(v ?? 30)}
                            className="w-28"
                        />
                    </div>
                    <Label className="flex items-center gap-2 font-normal">
                        <Switch checked={write} onCheckedChange={setWrite} />
                        {t('platform.tenant.supportWrite')}
                    </Label>
                    <Button
                        type="submit"
                        disabled={pending || reason.trim().length < 3}
                        className="sm:w-fit sm:justify-self-end"
                    >
                        <ExternalLink /> {t('platform.tenant.supportStart')}
                    </Button>
                </form>
            </DialogContent>
        </Dialog>
    );
}
