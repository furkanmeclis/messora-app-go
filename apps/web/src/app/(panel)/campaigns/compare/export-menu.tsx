'use client';

import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Sheet } from 'lucide-react';
import { toast } from 'sonner';
import { useReauth } from '@/components/reauth';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    comparisonExportAction,
    requestComparisonExportAction,
} from '../compare-actions';

const FORMATS = [
    ['pdf', 'exportPdf', FileText],
    ['xlsx', 'exportXlsx', FileSpreadsheet],
    ['csv', 'exportCsv', Sheet],
] as const;

type Request = Omit<
    Schemas['CampaignComparisonExportRequest'],
    'format' | 'locale' | 'timezone'
>;

/** Has the server make a file of the comparison and downloads it. */
export function ExportMenu({
    request,
    timezone,
    label,
    disabled,
}: {
    request: Request;
    timezone: string;
    label: string;
    disabled?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const { guard } = useReauth();
    const [busy, setBusy] = useState(false);
    const run = async (format: 'csv' | 'xlsx' | 'pdf') => {
        setBusy(true);
        const id = toast.loading(t('compare.preparing'));
        const fail = (message: string) => toast.error(message, { id });
        try {
            const r = await guard(() =>
                requestComparisonExportAction({
                    ...request,
                    format,
                    locale,
                    timezone,
                }),
            );
            if (!r.ok) return void fail(r.message);
            // Usually a second or two; a busy server may take longer.
            for (let i = 0; i < 40; i++) {
                await new Promise((ok) => setTimeout(ok, i < 5 ? 700 : 2000));
                const e = await comparisonExportAction(r.data.id);
                if (!e.ok || e.data?.status === 'failed')
                    return void fail(t('compare.exportFailed'));
                if (e.data?.status !== 'done') continue;
                const href = `/bff/campaigns/compare/exports/${r.data.id}`;
                const a = document.createElement('a');
                a.href = href;
                a.download = e.data.filename ?? '';
                document.body.append(a);
                a.click();
                a.remove();
                toast.success(t('compare.ready'), {
                    id,
                    action: (
                        <a
                            href={href}
                            download={e.data.filename ?? undefined}
                            className="ml-auto text-sm font-medium underline"
                        >
                            {t('compare.download')}
                        </a>
                    ),
                });
                return;
            }
            fail(t('compare.exportSlow'));
        } catch {
            fail(t('compare.exportFailed'));
        } finally {
            setBusy(false);
        }
    };
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="outline"
                    disabled={disabled || busy}
                    data-testid="compare-export"
                >
                    {busy ? <Spinner /> : <Download />} {label}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                    {t('compare.exportHint')}
                </DropdownMenuLabel>
                {FORMATS.map(([format, key, Icon]) => (
                    <DropdownMenuItem
                        key={format}
                        onSelect={() => void run(format)}
                        data-testid={`export-${format}`}
                    >
                        <Icon /> {t(`compare.${key}`)}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
