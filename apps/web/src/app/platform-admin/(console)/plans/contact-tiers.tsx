'use client';

import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useT } from '@/i18n/client';
import { fromKurus, toKurus } from '@/lib/billing';
import type { Schemas } from '@/lib/types';

/*
 * Contact tiers of a plan (Phase 18 P1): ranges with a price on top of the
 * plan's. A minimal editor until the plans page is redesigned (P2).
 */

export type TierDraft = {
    key: string;
    max_contacts: string;
    monthly_price: string;
    yearly_price: string;
};

/** The editor's rows of a plan's tiers (a yearly price of ten monthly
 * prices is the default, shown empty). */
export function tierDrafts(
    tiers: Schemas['ContactTier'][] | undefined,
): TierDraft[] {
    return (tiers ?? []).map((t) => {
        const m = toKurus(t.monthly_price) ?? 0;
        const y = toKurus(t.yearly_price) ?? 0;
        return {
            key: t.key,
            max_contacts: String(t.max_contacts),
            monthly_price: t.monthly_price,
            yearly_price: y === m * 10 ? '' : t.yearly_price,
        };
    });
}

function amount(v: string): string {
    const k = toKurus(v.trim() || '0');
    return fromKurus(k ?? 0);
}

/** The API's input of the editor's rows. */
export function tierInputs(rows: TierDraft[]): Schemas['ContactTierInput'][] {
    return rows.map((r) => ({
        key: r.key.trim(),
        max_contacts: Number(r.max_contacts) || 0,
        monthly_price: amount(r.monthly_price),
        yearly_price: r.yearly_price.trim() ? amount(r.yearly_price) : null,
    }));
}

export function ContactTiersEditor({
    value,
    onChange,
}: {
    value: TierDraft[];
    onChange: (v: TierDraft[]) => void;
}) {
    const t = useT();
    const set = (i: number, k: keyof TierDraft, v: string) =>
        onChange(value.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
    return (
        <fieldset className="grid gap-3" data-testid="contact-tiers-editor">
            <legend className="text-sm font-medium">
                {t('cards.admin.tiers.title')}
            </legend>
            <p className="text-xs text-muted-foreground">
                {t('cards.admin.tiers.description')}
            </p>
            {value.length > 0 && (
                <div className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2 text-xs text-muted-foreground">
                    <span>{t('cards.admin.tiers.key')}</span>
                    <span>{t('cards.admin.tiers.max')}</span>
                    <span>{t('cards.admin.tiers.monthly')}</span>
                    <span>{t('cards.admin.tiers.yearly')}</span>
                    <span />
                </div>
            )}
            {value.map((r, i) => (
                <div
                    key={i}
                    className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2"
                    data-testid="contact-tier-row"
                >
                    <Input
                        value={r.key}
                        className="font-mono"
                        pattern="[a-z0-9][a-z0-9_\-]{0,29}"
                        required
                        aria-label={t('cards.admin.tiers.key')}
                        onChange={(e) => set(i, 'key', e.target.value)}
                    />
                    <Input
                        value={r.max_contacts}
                        inputMode="numeric"
                        aria-label={t('cards.admin.tiers.max')}
                        onChange={(e) => set(i, 'max_contacts', e.target.value)}
                    />
                    <Input
                        value={r.monthly_price}
                        inputMode="decimal"
                        aria-label={t('cards.admin.tiers.monthly')}
                        onChange={(e) =>
                            set(i, 'monthly_price', e.target.value)
                        }
                    />
                    <Input
                        value={r.yearly_price}
                        inputMode="decimal"
                        aria-label={t('cards.admin.tiers.yearly')}
                        onChange={(e) => set(i, 'yearly_price', e.target.value)}
                    />
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={t('cards.admin.tiers.remove')}
                        onClick={() =>
                            onChange(value.filter((_, j) => j !== i))
                        }
                    >
                        <Trash2 />
                    </Button>
                </div>
            ))}
            <div>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    data-testid="contact-tier-add"
                    onClick={() =>
                        onChange([
                            ...value,
                            {
                                key: `c${value.length + 1}`,
                                max_contacts: '0',
                                monthly_price: '0.00',
                                yearly_price: '',
                            },
                        ])
                    }
                >
                    <Plus />
                    {t('cards.admin.tiers.add')}
                </Button>
            </div>
        </fieldset>
    );
}
