'use client';

import { ArrowDownWideNarrow } from 'lucide-react';
import { useMemberId } from '@/components/member';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useStoredChoice } from '@/hooks/use-stored-flag';
import { useT } from '@/i18n/client';
import { TEMPLATE_SORTS, type TemplateSort } from '@/lib/template-sort';
import { cn } from '@/lib/utils';

/** The person's order of templates, the same in every list. */
export function useTemplateSort() {
    return useStoredChoice<TemplateSort>(
        `messora.template-sort.${useMemberId()}`,
        TEMPLATE_SORTS,
        'newest',
    );
}

export function TemplateSortSelect({
    value,
    onChange,
    className,
}: {
    value: TemplateSort;
    onChange: (v: TemplateSort) => void;
    className?: string;
}) {
    const t = useT();
    return (
        <Select
            value={value}
            onValueChange={(v) => onChange(v as TemplateSort)}
        >
            <SelectTrigger
                className={cn(
                    'w-auto min-w-36 *:data-[slot=select-value]:flex-1',
                    className,
                )}
                aria-label={t('templates.sort.label')}
                data-testid="template-sort"
            >
                <ArrowDownWideNarrow className="text-muted-foreground" />
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {TEMPLATE_SORTS.map((s) => (
                    <SelectItem key={s} value={s}>
                        {t(`templates.sort.${s}`)}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
