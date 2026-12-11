'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useT } from '@/i18n/client';
import { formatBytes } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { rotateSourceMapTokenAction } from '../../../mobile-app-actions';
import { CopyField } from '../../copy-field';

const UPLOAD = `curl -X PUT \\
  "$MESSORA_URL/api/v1/mobile/source-maps?platform=ios&app_version=1.0.1&build_number=45" \\
  -H "Authorization: Bearer $MESSORA_SOURCEMAP_TOKEN" \\
  -H "Content-Type: application/json" \\
  --data-binary @main.jsbundle.map`;

export function SourceMaps({ list }: { list: Schemas['MobileSourceMapList'] }) {
    const t = useT();
    const fmt = useFormatDateTime();
    const router = useRouter();
    const ask = useConfirm();
    const [token, setToken] = useState('');
    const [pending, start] = useTransition();
    const rotate = async () => {
        if (
            list.token.set &&
            !(await ask({
                title: t('mobileApp.sourceMaps.rotateTitle'),
                description: t('mobileApp.sourceMaps.rotateWarning'),
                confirmLabel: t('mobileApp.sourceMaps.rotate'),
                destructive: true,
            }))
        )
            return;
        start(async () => {
            const r = await rotateSourceMapTokenAction();
            if (notify(r)) {
                setToken(r.data.token);
                router.refresh();
            }
        });
    };
    return (
        <div className="grid max-w-5xl gap-6" data-testid="mobile-source-maps">
            <Card>
                <CardHeader>
                    <CardTitle>{t('mobileApp.sourceMaps.token')}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                    <p className="text-sm text-muted-foreground">
                        {list.token.set
                            ? t('mobileApp.sourceMaps.tokenSet', {
                                  hint: list.token.hint ?? '',
                                  time: list.token.created_at
                                      ? fmt(list.token.created_at)
                                      : '—',
                              })
                            : t('mobileApp.sourceMaps.tokenUnset')}
                    </p>
                    {token && (
                        <div className="grid gap-1.5">
                            <p className="text-sm font-medium">
                                {t('mobileApp.sourceMaps.shownOnce')}
                            </p>
                            <CopyField
                                value={token}
                                testId="source-map-token"
                            />
                        </div>
                    )}
                    <div>
                        <Button
                            onClick={rotate}
                            disabled={pending}
                            variant={list.token.set ? 'outline' : 'default'}
                            data-testid="source-map-rotate"
                        >
                            {list.token.set
                                ? t('mobileApp.sourceMaps.rotate')
                                : t('mobileApp.sourceMaps.create')}
                        </Button>
                    </div>
                    <div className="grid gap-1.5">
                        <p className="text-sm">
                            {t('mobileApp.sourceMaps.howTo')}
                        </p>
                        <pre className="overflow-auto rounded-lg bg-muted p-4 font-mono text-xs leading-relaxed">
                            {UPLOAD}
                        </pre>
                    </div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>{t('mobileApp.sourceMaps.uploaded')}</CardTitle>
                </CardHeader>
                <CardContent>
                    {list.maps.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('mobileApp.sourceMaps.empty')}
                        </p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>
                                        {t(
                                            'mobileApp.errors.columns.platforms',
                                        )}
                                    </TableHead>
                                    <TableHead>
                                        {t('mobileApp.errors.detail.version')}
                                    </TableHead>
                                    <TableHead>
                                        {t('mobileApp.sourceMaps.build')}
                                    </TableHead>
                                    <TableHead>
                                        {t('mobileApp.errors.detail.update')}
                                    </TableHead>
                                    <TableHead className="text-right">
                                        {t('mobileApp.sourceMaps.size')}
                                    </TableHead>
                                    <TableHead>
                                        {t('mobileApp.sourceMaps.uploadedAt')}
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {list.maps.map((m) => (
                                    <TableRow
                                        key={m.id}
                                        data-testid="source-map-row"
                                    >
                                        <TableCell>
                                            {t(
                                                `mobileApp.platform.${m.platform}`,
                                            )}
                                        </TableCell>
                                        <TableCell className="font-mono text-xs">
                                            {m.app_version}
                                        </TableCell>
                                        <TableCell className="font-mono text-xs">
                                            {m.build_number || '—'}
                                        </TableCell>
                                        <TableCell className="max-w-48 truncate font-mono text-xs">
                                            {m.update_id || '—'}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {formatBytes(m.size)}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap">
                                            {fmt(m.uploaded_at)}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
