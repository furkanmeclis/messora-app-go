'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CornerDownRight, Loader2, RotateCcw, Save } from 'lucide-react';
import { ExtensionIcon } from '@/components/extension-icon';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { updatePlanExtensionsAction } from '../../plan-actions';
import {
    CELLS,
    graceTotals,
    includedDisabled,
    matrixExtensions,
    matrixPatch,
    matrixRows,
    setCell,
    type Cell,
} from './extension-matrix';

/**
 * The plan × extension matrix (spec §5.1): one row per extension, grouped
 * by package, with included / purchasable / hidden. Saved on its own.
 */
export function ExtensionMatrixEditor({
    planKey,
    extensions,
    rules,
}: {
    planKey: string;
    extensions: Schemas['PlatformExtension'][];
    rules: Record<string, Schemas['PlanExtensionState']>;
}) {
    const t = useT();
    const router = useRouter();
    // Rows only for the extensions with a cell in the plan's matrix (a
    // live manifest): a draft or unpublished extension has none.
    const rows = useMemo(
        () => matrixRows(matrixExtensions(extensions, rules)),
        [extensions, rules],
    );
    const icons = new Map(extensions.map((e) => [e.key, e.icon_svg]));
    const [base, setBase] = useState<Record<string, Cell>>(rules);
    const [cells, setCells] = useState<Record<string, Cell>>(rules);
    const [grace, setGrace] = useState<{
        granted: number;
        appliedNow: number;
    } | null>(null);
    const [pending, start] = useTransition();
    const patch = matrixPatch(base, cells);
    const dirty = Object.keys(patch).length > 0;

    const save = () =>
        start(async () => {
            const r = await updatePlanExtensionsAction(planKey, patch);
            if (!notify(r)) return;
            const next = { ...cells, ...r.data.rules };
            setBase(next);
            setCells(next);
            setGrace(graceTotals(r.data.grace));
            router.refresh();
        });

    if (rows.length === 0) {
        return (
            <p className="text-sm text-muted-foreground">
                {t('market.admin.matrix.empty')}
            </p>
        );
    }

    return (
        <div className="grid gap-4" data-testid="plan-extension-matrix">
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="max-md:sr-only">
                        <tr className="border-b text-left text-muted-foreground">
                            <th className="py-2 pr-4 font-medium">
                                {t('market.admin.matrix.extension')}
                            </th>
                            <th className="py-2 font-medium">
                                {t('market.admin.matrix.title')}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => {
                            const locked = includedDisabled(row, cells);
                            return (
                                <tr
                                    key={row.key}
                                    className="border-b last:border-0 max-md:grid max-md:gap-1 max-md:py-2"
                                    data-testid="plan-extension-row"
                                    data-extension-key={row.key}
                                    data-depth={row.depth}
                                >
                                    <td
                                        className={cn(
                                            'py-2 pr-4',
                                            row.depth === 1 && 'pl-6',
                                        )}
                                    >
                                        <span className="flex items-center gap-2">
                                            {row.depth === 1 && (
                                                <CornerDownRight className="size-3.5 text-muted-foreground" />
                                            )}
                                            <ExtensionIcon
                                                svg={icons.get(row.key)}
                                                className="size-7 rounded-lg"
                                            />
                                            <span className="grid">
                                                <Link
                                                    href={`/extensions/${row.key}`}
                                                    className="font-medium hover:underline"
                                                >
                                                    {row.name}
                                                </Link>
                                                <code className="text-xs text-muted-foreground">
                                                    {row.key}
                                                </code>
                                            </span>
                                        </span>
                                    </td>
                                    <td className="py-2">
                                        <Segmented
                                            aria-label={row.name}
                                            value={cells[row.key]}
                                            disabled={pending}
                                            onValueChange={(c) =>
                                                setCells((x) =>
                                                    setCell(
                                                        x,
                                                        rows,
                                                        row.key,
                                                        c,
                                                    ),
                                                )
                                            }
                                            options={CELLS.map((c) => ({
                                                value: c,
                                                label: t(
                                                    `market.admin.matrix.cells.${c}`,
                                                ),
                                                disabled:
                                                    c === 'included' && locked,
                                                title:
                                                    c === 'included' && locked
                                                        ? t(
                                                              'market.admin.matrix.includedLocked',
                                                          )
                                                        : undefined,
                                                testId: `plan-extension-${row.key}-${c}`,
                                            }))}
                                        />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
                <span
                    className="mr-auto text-sm text-muted-foreground"
                    data-testid="plan-extension-grace"
                >
                    {dirty
                        ? t('market.admin.matrix.unsaved')
                        : grace &&
                          t('market.admin.matrix.grace', {
                              granted: String(grace.granted),
                              now: String(grace.appliedNow),
                          })}
                </span>
                <Button
                    variant="ghost"
                    disabled={!dirty || pending}
                    onClick={() => setCells(base)}
                >
                    <RotateCcw /> {t('admin.settings.reset')}
                </Button>
                <Button
                    disabled={!dirty || pending}
                    onClick={save}
                    data-testid="plan-extension-save"
                >
                    {pending ? <Loader2 className="animate-spin" /> : <Save />}
                    {t('market.admin.matrix.save')}
                </Button>
            </div>
        </div>
    );
}
