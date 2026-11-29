'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';

import { useT } from '@/i18n/client';
import { sanitizeSlugInput, slugify } from '@/lib/auth/slug';
import type { Schemas } from '@/lib/types';
import { createTenantAction } from '../../actions';
import { CopyField } from '../copy-field';

export function CreateTenant({ baseDomain }: { baseDomain: string }) {
    const t = useT();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [slugEdited, setSlugEdited] = useState(false);
    const [owner, setOwner] = useState('');
    const [trial, setTrial] = useState(14);
    const [locale, setLocale] = useState<'tr' | 'en'>('tr');
    const [created, setCreated] = useState<
        Schemas['PlatformTenantCreated'] | null
    >(null);
    const [pending, start] = useTransition();
    const effectiveSlug = slugEdited ? slug : slugify(name);

    const reset = () => {
        setName('');
        setSlug('');
        setSlugEdited(false);
        setOwner('');
        setTrial(14);
        setCreated(null);
    };
    const submit = () =>
        start(async () => {
            const r = await createTenantAction({
                name: name.trim(),
                slug: effectiveSlug,
                owner_email: owner.trim() || undefined,
                trial_days: trial,
                locale,
            });
            if (!notify(r)) return;
            setCreated(r.data);
            router.refresh();
        });

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (!o) reset();
            }}
        >
            <DialogTrigger asChild>
                <Button>
                    <Plus /> {t('platform.tenants.create')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t('platform.tenants.createTitle')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('platform.tenants.createDescription')}
                    </DialogDescription>
                </DialogHeader>
                {created ? (
                    <div className="space-y-4">
                        <p className="text-sm">
                            <Link
                                href={`/tenants/${created.tenant.id}`}
                                className="font-medium text-primary hover:underline"
                            >
                                {created.tenant.name}
                            </Link>{' '}
                            <span className="font-mono text-xs text-muted-foreground">
                                {created.tenant.primary_host}
                            </span>
                        </p>
                        {created.owner_invitation && (
                            <div className="space-y-2">
                                <Label>
                                    {t('platform.tenants.acceptLink')}
                                </Label>
                                <CopyField
                                    value={created.owner_invitation.accept_url}
                                    testId="owner-accept-url"
                                />
                                <p className="text-xs text-muted-foreground">
                                    {t('platform.tenants.acceptLinkHint')}
                                </p>
                            </div>
                        )}
                    </div>
                ) : (
                    <form
                        id="create-tenant"
                        className="grid gap-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            submit();
                        }}
                    >
                        <div className="grid gap-2">
                            <Label htmlFor="tenant-name">
                                {t('platform.tenants.name')}
                            </Label>
                            <Input
                                id="tenant-name"
                                required
                                maxLength={120}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="tenant-slug">
                                {t('platform.tenants.slug')}
                            </Label>
                            <div className="flex items-center gap-2">
                                <Input
                                    id="tenant-slug"
                                    required
                                    maxLength={30}
                                    value={effectiveSlug}
                                    onChange={(e) => {
                                        setSlugEdited(true);
                                        setSlug(
                                            sanitizeSlugInput(e.target.value),
                                        );
                                    }}
                                    className="font-mono"
                                />
                                <span className="text-sm whitespace-nowrap text-muted-foreground">
                                    .{baseDomain}
                                </span>
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="tenant-owner">
                                {t('platform.tenants.ownerEmail')}
                            </Label>
                            <Input
                                id="tenant-owner"
                                type="email"
                                value={owner}
                                onChange={(e) => setOwner(e.target.value)}
                            />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="tenant-trial">
                                    {t('platform.tenants.trialDays')}
                                </Label>
                                <NumberField
                                    id="tenant-trial"
                                    min={0}
                                    max={365}
                                    value={trial}
                                    onValueChange={(v) => setTrial(v ?? 0)}
                                />
                                <p className="text-xs text-muted-foreground">
                                    {t('platform.tenants.trialDaysHint')}
                                </p>
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="tenant-locale">
                                    {t('platform.tenants.language')}
                                </Label>
                                <Select
                                    value={locale}
                                    onValueChange={(v) =>
                                        setLocale(v === 'en' ? 'en' : 'tr')
                                    }
                                >
                                    <SelectTrigger id="tenant-locale">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="tr">
                                            Türkçe
                                        </SelectItem>
                                        <SelectItem value="en">
                                            English
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </form>
                )}
                <DialogFooter>
                    {created ? (
                        <Button onClick={() => setOpen(false)}>
                            {t('common.close')}
                        </Button>
                    ) : (
                        <Button
                            type="submit"
                            form="create-tenant"
                            disabled={pending || !name || !effectiveSlug}
                        >
                            {t('common.create')}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
