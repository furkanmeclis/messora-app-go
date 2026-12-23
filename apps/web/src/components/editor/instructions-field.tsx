'use client';

import { useState } from 'react';
import { Segmented } from '@/components/ui/segmented';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { RichTextEditor } from '.';
import { VISUAL_LIMIT } from './markdown-io';

type Mode = 'visual' | 'source';

/**
 * A long Markdown text an AI reads (its instructions): the visual editor,
 * or the text as it is stored. A text too long for the visual editor opens
 * as text.
 */
export function InstructionsField({
    id,
    value,
    onChange,
    label,
    maxLength,
    disabled = false,
}: {
    id: string;
    value: string;
    onChange: (md: string) => void;
    /** The accessible name of the field. */
    label: string;
    maxLength: number;
    disabled?: boolean;
}) {
    const t = useT();
    const [chosen, setChosen] = useState<Mode>(() =>
        value.length > VISUAL_LIMIT ? 'source' : 'visual',
    );
    const long = value.length > VISUAL_LIMIT;
    return (
        <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Segmented<Mode>
                    aria-label={t('editor.mode.label')}
                    value={chosen}
                    onValueChange={setChosen}
                    options={[
                        {
                            value: 'visual',
                            label: t('editor.mode.visual'),
                            disabled: long && chosen === 'source',
                            testId: 'instructions-visual',
                        },
                        {
                            value: 'source',
                            label: t('editor.mode.source'),
                            testId: 'instructions-source',
                        },
                    ]}
                />
                {long && chosen === 'source' && (
                    <p className="text-xs text-muted-foreground">
                        {t('editor.mode.long')}
                    </p>
                )}
            </div>
            {chosen === 'visual' ? (
                <RichTextEditor
                    id={id}
                    testId={id}
                    ariaLabel={label}
                    value={value}
                    onChange={onChange}
                    disabled={disabled}
                    minHeight={384}
                    plain
                />
            ) : (
                <Textarea
                    id={id}
                    data-testid={id}
                    aria-label={label}
                    value={value}
                    maxLength={maxLength}
                    disabled={disabled}
                    onChange={(e) => onChange(e.target.value)}
                    className="min-h-96 font-mono text-sm leading-relaxed"
                />
            )}
        </div>
    );
}
