'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Eye, FileCode2 } from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '@/i18n/client';
import { formatBytes } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { rotateSourceMapTokenAction } from '../../../mobile-app-actions';
import { DetailSheet, EmptyState, Facts } from '../../admin-table';
import { CopyField } from '../../copy-field';

type SourceMap = Schemas['MobileSourceMap'];

const UPLOAD = `curl -X PUT \\
  "$MESSORA_URL/api/v1/mobile/source-maps?platform=ios&app_version=1.0.1&build_number=45" \\
  -H "Authorization: Bearer $MESSORA_SOURCEMAP_TOKEN" \\
  -H "Content-Type: application/json" \\
  --data-binary @main.jsbundle.map`;

/** The upload token CI uses, with the upload command. */
export function SourceMapToken({
    token: current,
}: {
    token: Schemas['MobileSourceMapToken'];
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const router = useRouter();
    const ask = useConfirm();
    const [token, setToken] = useState('');
    const [pending, start] = useTransition();
    const rotate = async () => {
        if (
            current.set &&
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
        <div className="max-w-5xl" data-testid="mobile-source-maps">
            <Card>
                <CardHeader>
                    <CardTitle>{t('mobileApp.sourceMaps.token')}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                    <p className="text-sm text-muted-foreground">
                        {current.set
                            ? t('mobileApp.sourceMaps.tokenSet', {
                                  hint: current.hint ?? '',
                                  time: current.created_at
                                      ? fmt(current.created_at)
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
                            variant={current.set ? 'outline' : 'default'}
                            data-testid="source-map-rotate"
                        >
                            {current.set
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
        </div>
    );
}

/** The uploaded source maps; a row opens its details. */
export function SourceMapList({ maps }: { maps: SourceMap[] }) {
    const t = useT();
    const fmt = useFormatDateTime();
    const [open, setOpen] = useState<SourceMap | null>(null);
    const columns: ClientColumn<SourceMap>[] = [
        {
            id: 'platform',
            header: t('mobileApp.errors.columns.platforms'),
            sortValue: (m) => m.platform,
            cell: (m) => t(`mobileApp.platform.${m.platform}`),
        },
        {
            id: 'version',
            header: t('mobileApp.errors.detail.version'),
            hideable: false,
            sortValue: (m) => m.app_version,
            cell: (m) => (
                <span className="font-mono text-xs">{m.app_version}</span>
            ),
        },
        {
            id: 'build',
            header: t('mobileApp.sourceMaps.build'),
            sortValue: (m) => m.build_number,
            cell: (m) => (
                <span className="font-mono text-xs">
                    {m.build_number || '—'}
                </span>
            ),
        },
        {
            id: 'update',
            header: t('mobileApp.errors.detail.update'),
            cell: (m) => (
                <span className="block max-w-48 truncate font-mono text-xs">
                    {m.update_id || '—'}
                </span>
            ),
        },
        {
            id: 'size',
            header: t('mobileApp.sourceMaps.size'),
            sortValue: (m) => m.size,
            cell: (m) => formatBytes(m.size),
        },
        {
            id: 'uploaded',
            header: t('mobileApp.sourceMaps.uploadedAt'),
            sortValue: (m) => new Date(m.uploaded_at),
            cell: (m) => (
                <span className="whitespace-nowrap">{fmt(m.uploaded_at)}</span>
            ),
        },
    ];
    return (
        <>
            <h2 className="mb-3 text-sm font-semibold">
                {t('mobileApp.sourceMaps.uploaded')}
            </h2>
            <ClientDataTable
                rows={maps}
                columns={columns}
                rowId={(m) => m.id}
                storageKey="admin:mobile-source-maps"
                initialSort="-uploaded"
                rowTestId="source-map-row"
                searchText={(m) =>
                    `${m.app_version} ${m.build_number} ${m.update_id}`
                }
                searchPlaceholder={t('table.search')}
                onRowClick={setOpen}
                rowMenu={(m) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => setOpen(m),
                        },
                    ],
                ]}
                empty={
                    <EmptyState
                        icon={<FileCode2 />}
                        title={t('mobileApp.sourceMaps.empty')}
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
            <DetailSheet
                open={open !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={
                    open &&
                    `${t(`mobileApp.platform.${open.platform}`)} ${open.app_version}`
                }
                description={open ? fmt(open.uploaded_at) : undefined}
            >
                {open && (
                    <Facts
                        items={[
                            { label: 'ID', value: open.id, mono: true },
                            {
                                label: t('mobileApp.sourceMaps.build'),
                                value: open.build_number || null,
                                mono: true,
                            },
                            {
                                label: t('mobileApp.errors.detail.update'),
                                value: open.update_id || null,
                                mono: true,
                            },
                            {
                                label: t('mobileApp.sourceMaps.size'),
                                value: formatBytes(open.size),
                            },
                        ]}
                    />
                )}
            </DetailSheet>
        </>
    );
}
