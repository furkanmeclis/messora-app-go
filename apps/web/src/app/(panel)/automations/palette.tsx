'use client';

import { useState } from 'react';
import Link from 'next/link';
import { GripVertical, Lock } from 'lucide-react';
import { ExtensionIcon } from '@/components/extension-icon';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { marketHref } from '@/lib/feature-gates';
import { cn } from '@/lib/utils';
import {
    availableStepTypes,
    CATEGORIES,
    extensionActions,
    type ExtensionPoints,
    lockedStep,
    mk,
    pointTitle,
    type StepType,
    stepLabel,
} from './model';
import { CATEGORY_STYLE, StepIcon } from './nodes';

/**
 * Drag-and-drop payload type for a palette item: the step type, and for an
 * extension's action "extension_action|<extension>/<action>".
 */
export const DND_TYPE = 'application/x-messora-step';

const ITEM =
    'group flex w-full cursor-grab items-center gap-2 rounded-lg px-1.5 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50';

/** The name of an extension a step needs (the plan feature's name). */
const EXTENSION_NAME: Readonly<Record<string, MessageKey>> = {
    'ai-agents': 'plans.features.ai_agents.name',
    webhooks: 'plans.features.webhooks.name',
};

/**
 * The node palette: every step type by category. Drag an item onto the
 * canvas, or click it to add it after the selected node. Installed
 * extensions' actions are offered one by one, with the extension's logo.
 * AI and HTTP steps are locked, with a Market link, while their extension
 * is not active (states: /me tenant.plan.extensions).
 */
export function Palette({
    onAdd,
    disabled,
    extensions,
    states,
}: {
    onAdd: (type: StepType, action?: string) => void;
    disabled?: boolean;
    extensions?: readonly ExtensionPoints[];
    states?: Readonly<Record<string, string>>;
}) {
    const t = useT();
    const types = availableStepTypes(extensions).filter(
        (s) => s.type !== 'extension_action',
    );
    const actions = extensionActions(extensions);
    // One Tab stop (toolbar pattern): the arrow keys go through the steps.
    const keys = CATEGORIES.flatMap((c) => [
        ...types.filter((s) => s.category === c).map((s) => s.type as string),
        ...(c === 'integration' ? actions.map((a) => a.key) : []),
    ]);
    const [last, setLast] = useState<string | null>(null);
    const current = last && keys.includes(last) ? last : keys[0];
    const stop = (key: string) => ({
        'data-palette-key': key,
        tabIndex: key === current ? 0 : -1,
        onFocus: () => setLast(key),
    });
    const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const items = [
            ...e.currentTarget.querySelectorAll<HTMLElement>(
                '[data-palette-key]',
            ),
        ];
        const at = items.indexOf(document.activeElement as HTMLElement);
        const to = {
            ArrowDown: (at + 1) % items.length,
            ArrowUp: (at - 1 + items.length) % items.length,
            Home: 0,
            End: items.length - 1,
        }[e.key];
        if (at < 0 || to === undefined) return;
        e.preventDefault();
        items[to]?.focus();
    };
    return (
        <nav
            aria-label={t('automations.palette.title')}
            className="flex h-full flex-col"
        >
            <div className="border-b px-3 py-2.5">
                <h2 className="text-sm font-semibold">
                    {t('automations.palette.title')}
                </h2>
                <p className="text-xs text-muted-foreground">
                    {t('automations.palette.hint')}
                </p>
            </div>
            <div
                role="toolbar"
                aria-orientation="vertical"
                aria-label={t('automations.palette.title')}
                onKeyDown={onKeyDown}
                className="min-h-0 flex-1 space-y-4 overflow-y-auto p-2"
            >
                {CATEGORIES.map((c) => (
                    <section key={c} aria-labelledby={`palette-${c}`}>
                        <h3
                            id={`palette-${c}`}
                            className="mb-1 flex items-center gap-1.5 px-1.5 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase"
                        >
                            <span
                                className={cn(
                                    'size-1.5 rounded-full',
                                    CATEGORY_STYLE[c].dot,
                                )}
                            />
                            {t(mk(`automations.categories.${c}`))}
                        </h3>
                        <ul className="space-y-0.5">
                            {types
                                .filter((s) => s.category === c)
                                .map((s) => {
                                    const lock = lockedStep(s.type, states);
                                    if (lock)
                                        return (
                                            <li key={s.type}>
                                                <LockedItem
                                                    type={s.type}
                                                    category={c}
                                                    extension={lock}
                                                    label={stepLabel(s.type, t)}
                                                    stop={stop(s.type)}
                                                />
                                            </li>
                                        );
                                    return (
                                        <li key={s.type}>
                                            <button
                                                type="button"
                                                draggable={!disabled}
                                                disabled={disabled}
                                                data-testid="palette-item"
                                                data-step-type={s.type}
                                                {...stop(s.type)}
                                                title={t(
                                                    mk(
                                                        `automations.steps.${s.type}.hint`,
                                                    ),
                                                )}
                                                aria-label={t(
                                                    'automations.palette.add',
                                                    {
                                                        step: stepLabel(
                                                            s.type,
                                                            t,
                                                        ),
                                                    },
                                                )}
                                                onClick={() => onAdd(s.type)}
                                                onDragStart={(e) => {
                                                    e.dataTransfer.setData(
                                                        DND_TYPE,
                                                        s.type,
                                                    );
                                                    e.dataTransfer.effectAllowed =
                                                        'copy';
                                                }}
                                                className={ITEM}
                                            >
                                                <span
                                                    className={cn(
                                                        'flex size-7 shrink-0 items-center justify-center rounded-md',
                                                        CATEGORY_STYLE[c].chip,
                                                    )}
                                                >
                                                    <StepIcon
                                                        type={s.type}
                                                        className="size-3.5"
                                                    />
                                                </span>
                                                <span className="line-clamp-2 min-w-0 flex-1 leading-tight break-words hyphens-auto">
                                                    {stepLabel(s.type, t)}
                                                </span>
                                                <GripVertical className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                                            </button>
                                        </li>
                                    );
                                })}
                            {c === 'integration' &&
                                actions.map((a) => {
                                    const title = pointTitle(a.ext, a.point);
                                    return (
                                        <li key={a.key}>
                                            <button
                                                type="button"
                                                draggable={!disabled}
                                                disabled={disabled}
                                                data-testid="palette-item"
                                                data-step-type="extension_action"
                                                data-action={a.key}
                                                {...stop(a.key)}
                                                title={
                                                    a.point.description ?? title
                                                }
                                                aria-label={t(
                                                    'automations.palette.add',
                                                    { step: title },
                                                )}
                                                onClick={() =>
                                                    onAdd(
                                                        'extension_action',
                                                        a.key,
                                                    )
                                                }
                                                onDragStart={(e) => {
                                                    e.dataTransfer.setData(
                                                        DND_TYPE,
                                                        `extension_action|${a.key}`,
                                                    );
                                                    e.dataTransfer.effectAllowed =
                                                        'copy';
                                                }}
                                                className={ITEM}
                                            >
                                                <ExtensionIcon
                                                    svg={a.ext.icon_svg}
                                                    className="size-7 rounded-md"
                                                />
                                                <span className="line-clamp-2 min-w-0 flex-1 leading-tight break-words hyphens-auto">
                                                    {title}
                                                </span>
                                                <GripVertical className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                                            </button>
                                        </li>
                                    );
                                })}
                        </ul>
                    </section>
                ))}
            </div>
        </nav>
    );
}

/** A step whose extension is not active: not draggable, with a link to
 * the extension's Market page. */
function LockedItem({
    type,
    category,
    extension,
    label,
    stop,
}: {
    type: StepType;
    category: (typeof CATEGORIES)[number];
    extension: string;
    label: string;
    /** Its place in the palette's keyboard order. */
    stop: React.HTMLAttributes<HTMLElement>;
}) {
    const t = useT();
    const nameKey = EXTENSION_NAME[extension];
    const hint = t('automations.palette.locked', {
        extension: nameKey ? t(nameKey) : extension,
    });
    return (
        <div
            className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm text-muted-foreground"
            data-testid="palette-item-locked"
            data-step-type={type}
            title={hint}
        >
            <span
                className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-md opacity-50',
                    CATEGORY_STYLE[category].chip,
                )}
            >
                <StepIcon type={type} className="size-3.5" />
            </span>
            <span className="line-clamp-2 min-w-0 flex-1 leading-tight break-words hyphens-auto">
                {label}
            </span>
            <Link
                {...stop}
                href={marketHref(extension)}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
                aria-label={`${hint}: ${t('automations.palette.openMarket')}`}
            >
                <Lock className="size-3" />
                {t('automations.palette.openMarket')}
            </Link>
        </div>
    );
}
