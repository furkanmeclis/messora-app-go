'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Puzzle } from 'lucide-react';
import {
    useDisplayPrefs,
    useFormatDateTime,
} from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useT } from '@/i18n/client';
import { zonedToUtc } from '@/lib/timezone';
import type { Schemas } from '@/lib/types';
import {
    grantExtensionRightAction,
    revokeExtensionRightAction,
} from '../../../extension-actions';
import { ConfirmReason } from '../../confirm-reason';

type Right = Schemas['PlatformExtensionRight'];

/**
 * A company's extension rights (every source) and the admin's override:
 * give it an extension until a date or for good, or end such a grant.
 */
export function TenantExtensions({
    tenantId,
    rights,
    extensions,
}: {
    tenantId: string;
    rights: Right[];
    extensions: { key: string; name: string }[];
}) {
    const t = useT();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const { timeZone } = useDisplayPrefs();
    const [extension, setExtension] = useState('');
    const [ends, setEnds] = useState('');
    const [reason, setReason] = useState('');
    const [pending, start] = useTransition();
    const name = (key: string) =>
        extensions.find((e) => e.key === key)?.name ?? key;
    const submit = () =>
        start(async () => {
            const r = await grantExtensionRightAction(tenantId, {
                extension,
                reason: reason.trim(),
                ends_at: zonedToUtc(ends, timeZone)?.toISOString() ?? null,
            });
            if (notify(r)) {
                setReason('');
                setEnds('');
                router.refresh();
            }
        });
    return (
        <Card data-testid="tenant-extension-rights">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Puzzle className="size-4 text-primary" />
                    {t('market.admin.grants.title')}
                </CardTitle>
                <CardDescription>
                    {t('market.admin.grants.hint')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
                <form
                    className="grid gap-4 sm:grid-cols-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                >
                    <div className="grid gap-2">
                        <Label>{t('market.admin.grants.extension')}</Label>
                        <Select value={extension} onValueChange={setExtension}>
                            <SelectTrigger data-testid="grant-extension">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {extensions.map((e) => (
                                    <SelectItem key={e.key} value={e.key}>
                                        {e.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="grant-extension-ends">
                            {t('market.admin.grants.endsAt')}
                        </Label>
                        <DateTimePicker
                            id="grant-extension-ends"
                            value={ends}
                            onValueChange={setEnds}
                        />
                        <p className="text-xs text-muted-foreground">
                            {t('market.admin.grants.endsHint')}
                        </p>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="grant-extension-reason">
                            {t('market.admin.grants.reason')}
                        </Label>
                        <Input
                            id="grant-extension-reason"
                            value={reason}
                            minLength={3}
                            maxLength={500}
                            required
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </div>
                    <Button
                        type="submit"
                        variant="outline"
                        className="justify-self-start sm:col-span-3"
                        disabled={
                            pending || !extension || reason.trim().length < 3
                        }
                        data-testid="grant-extension-submit"
                    >
                        {t('market.admin.grants.grant')}
                    </Button>
                </form>
                {rights.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('market.admin.grants.none')}
                    </p>
                ) : (
                    <div className="overflow-x-auto rounded-lg border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>
                                        {t('market.admin.grants.extension')}
                                    </TableHead>
                                    <TableHead>
                                        {t('market.admin.grants.source')}
                                    </TableHead>
                                    <TableHead>
                                        {t('market.admin.grants.status')}
                                    </TableHead>
                                    <TableHead>
                                        {t('market.admin.grants.endsAt')}
                                    </TableHead>
                                    <TableHead>
                                        {t('market.admin.grants.note')}
                                    </TableHead>
                                    <TableHead />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rights.map((r) => (
                                    <TableRow
                                        key={r.id}
                                        data-testid="tenant-extension-right"
                                    >
                                        <TableCell className="font-medium">
                                            {name(r.extension)}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline">
                                                {t(
                                                    `market.admin.grants.sources.${r.source}`,
                                                )}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            {r.active
                                                ? t(
                                                      'market.admin.grants.active',
                                                  )
                                                : t(
                                                      'market.admin.grants.ended',
                                                  )}
                                        </TableCell>
                                        <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                                            {r.ends_at
                                                ? fmt(r.ends_at)
                                                : t(
                                                      'market.admin.grants.forGood',
                                                  )}
                                        </TableCell>
                                        <TableCell
                                            className="max-w-56 truncate text-sm"
                                            title={r.note}
                                        >
                                            {r.note}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {r.source === 'admin' &&
                                                r.active && (
                                                    <ConfirmReason
                                                        size="xs"
                                                        destructive
                                                        label={t(
                                                            'market.admin.grants.revoke',
                                                        )}
                                                        title={t(
                                                            'market.admin.grants.revokeTitle',
                                                        )}
                                                        description={t(
                                                            'market.admin.grants.revokeBody',
                                                        )}
                                                        testId="revoke-extension-right"
                                                        onConfirm={async (
                                                            why,
                                                        ) => {
                                                            const res =
                                                                await revokeExtensionRightAction(
                                                                    tenantId,
                                                                    r.id,
                                                                    why,
                                                                );
                                                            if (!notify(res))
                                                                return false;
                                                            router.refresh();
                                                            return true;
                                                        }}
                                                    />
                                                )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
