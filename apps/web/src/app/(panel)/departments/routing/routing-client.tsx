'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
    ArrowDown,
    ArrowRight,
    ArrowUp,
    Bot,
    Flag,
    Phone,
    Plus,
    Tag as TagIcon,
    Trash2,
    Webhook,
} from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import { moveMethod } from '@/lib/departments';
import type { PhoneNumber, Schemas, Tag } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Row, Section } from '../../settings/section';
import { saveRoutingAction } from '../actions';

type Routing = Schemas['DepartmentRouting'];
type Department = Schemas['Department'];
type Method = Schemas['DepartmentRoutingMethod'];

const ICONS = {
    number: Phone,
    tag: TagIcon,
    ai: Bot,
    external: Webhook,
} as const;

/** The routing chain as the steps a new conversation goes through: every
 * method with its own rules, the default department at the end. */
export function RoutingClient({
    routing,
    departments,
    numbers,
    tags,
    aiAvailable,
    manage,
}: {
    routing: Routing;
    departments: Department[];
    numbers: PhoneNumber[];
    tags: Tag[];
    aiAvailable: boolean;
    manage: boolean;
}) {
    const t = useT();
    const [server, setServer] = useState(routing);
    const [v, setV] = useState(routing);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, start] = useTransition();
    const dirty = JSON.stringify(v) !== JSON.stringify(server);
    const set = (p: Partial<Routing>) => setV((x) => ({ ...x, ...p }));
    const save = () =>
        start(async () => {
            const r = await saveRoutingAction(v);
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setServer(r.data);
                setV(r.data);
            }
        });
    const firstDept = departments[0]?.id ?? '';
    const fallback = departments.find((d) => d.is_default);

    const rulesOf = (m: Method) => {
        switch (m) {
            case 'number':
                return (
                    <Rules
                        rules={v.number_rules.map((r) => ({
                            from: r.phone_number_id,
                            to: r.department_id,
                        }))}
                        label={t('departments.routing.numberRules')}
                        sources={numbers.map((n) => ({
                            id: n.id,
                            name: n.display_phone_number,
                        }))}
                        departments={departments}
                        defaultTo={firstDept}
                        manage={manage}
                        error={errors.number_rules}
                        onChange={(rules) =>
                            set({
                                number_rules: rules.map((r) => ({
                                    phone_number_id: r.from,
                                    department_id: r.to,
                                })),
                            })
                        }
                    />
                );
            case 'tag':
                return (
                    <Rules
                        ordered
                        rules={v.tag_rules.map((r) => ({
                            from: r.tag_id,
                            to: r.department_id,
                        }))}
                        label={t('departments.routing.tagRules')}
                        sources={tags}
                        departments={departments}
                        defaultTo={firstDept}
                        manage={manage}
                        error={errors.tag_rules}
                        onChange={(rules) =>
                            set({
                                tag_rules: rules.map((r) => ({
                                    tag_id: r.from,
                                    department_id: r.to,
                                })),
                            })
                        }
                    />
                );
            case 'ai':
                return (
                    <Row
                        label={t('departments.routing.threshold')}
                        hint={t('departments.routing.thresholdHint')}
                    >
                        <div className="flex items-center gap-3">
                            <Slider
                                className="max-w-64"
                                min={0.5}
                                max={0.95}
                                step={0.05}
                                disabled={!manage}
                                aria-label={t('departments.routing.threshold')}
                                value={[v.ai_threshold]}
                                onValueChange={([x]) =>
                                    set({ ai_threshold: x ?? v.ai_threshold })
                                }
                            />
                            <span className="w-12 text-sm tabular-nums">
                                {Math.round(v.ai_threshold * 100)}%
                            </span>
                        </div>
                    </Row>
                );
            case 'external':
                return manage ? (
                    <Button variant="outline" size="sm" asChild>
                        <Link href="/departments/classifier">
                            {t('departments.routing.externalSetup')}
                        </Link>
                    </Button>
                ) : null;
        }
    };

    return (
        <Section
            className="max-w-3xl"
            title={t('departments.routing.title')}
            readOnly={!manage}
            dirty={dirty}
            saving={saving}
            onSave={save}
            onReset={() => {
                setV(server);
                setErrors({});
            }}
        >
            <ol data-testid="routing-chain">
                {v.methods.map((m, i) => {
                    const Icon = ICONS[m.method];
                    const missing = m.method === 'ai' && !aiAvailable;
                    const move = (by: 1 | -1) =>
                        set({ methods: moveMethod(v.methods, i, by) });
                    return (
                        <Step
                            key={m.method}
                            icon={<Icon className="size-4" />}
                            on={m.enabled}
                        >
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-medium">
                                        {i + 1}.{' '}
                                        {t(
                                            `departments.routing.methods.${m.method}`,
                                        )}
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        {missing
                                            ? t(
                                                  'departments.routing.aiUnavailable',
                                              )
                                            : t(
                                                  `departments.routing.methodHints.${m.method}`,
                                              )}
                                    </p>
                                </div>
                                {manage && (
                                    <>
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label={t(
                                                'departments.routing.up',
                                            )}
                                            disabled={i === 0}
                                            onClick={() => move(-1)}
                                        >
                                            <ArrowUp />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label={t(
                                                'departments.routing.down',
                                            )}
                                            disabled={
                                                i === v.methods.length - 1
                                            }
                                            onClick={() => move(1)}
                                        >
                                            <ArrowDown />
                                        </Button>
                                    </>
                                )}
                                <Switch
                                    className="mt-1.5"
                                    checked={m.enabled}
                                    disabled={
                                        !manage || (missing && !m.enabled)
                                    }
                                    aria-label={t(
                                        `departments.routing.methods.${m.method}`,
                                    )}
                                    onCheckedChange={(on) =>
                                        set({
                                            methods: v.methods.map((y) =>
                                                y.method === m.method
                                                    ? { ...y, enabled: on }
                                                    : y,
                                            ),
                                        })
                                    }
                                />
                            </div>
                            {m.enabled && (
                                <div className="mt-3">{rulesOf(m.method)}</div>
                            )}
                        </Step>
                    );
                })}
                <Step icon={<Flag className="size-4" />} on last>
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {t('departments.routing.defaultLast')}
                        {fallback && (
                            <Badge variant="secondary">{fallback.name}</Badge>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {t('departments.defaultHint')}
                    </p>
                </Step>
            </ol>
        </Section>
    );
}

/** One step of the chain, joined to the next by a line. */
function Step({
    icon,
    on,
    last,
    children,
}: {
    icon: React.ReactNode;
    on: boolean;
    last?: boolean;
    children: React.ReactNode;
}) {
    return (
        <li className="relative flex gap-4 pb-6 last:pb-0">
            {!last && (
                <span
                    aria-hidden
                    className="absolute top-9 bottom-0 left-[1.0625rem] w-px bg-border"
                />
            )}
            <span
                aria-hidden
                className={cn(
                    'z-10 flex size-9 shrink-0 items-center justify-center rounded-full border',
                    on
                        ? 'border-primary/30 bg-primary/10 text-primary'
                        : 'bg-muted text-muted-foreground',
                )}
            >
                {icon}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">{children}</div>
        </li>
    );
}

type Rule = { from: string; to: string };

/** "This leads to that department" rules of one step. */
function Rules({
    rules,
    label,
    sources,
    departments,
    defaultTo,
    ordered,
    manage,
    error,
    onChange,
}: {
    rules: Rule[];
    label: string;
    sources: { id: string; name: string }[];
    departments: Department[];
    defaultTo: string;
    /** The first match wins, so the order can be changed. */
    ordered?: boolean;
    manage: boolean;
    error?: string;
    onChange: (rules: Rule[]) => void;
}) {
    const t = useT();
    const patch = (i: number, p: Partial<Rule>) =>
        onChange(rules.map((r, j) => (j === i ? { ...r, ...p } : r)));
    // A new rule starts with a source no other rule uses yet.
    const next =
        sources.find((s) => !rules.some((r) => r.from === s.id)) ?? sources[0];
    return (
        <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
            {rules.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    {t('departments.routing.noRules')}
                </p>
            )}
            {rules.map((r, i) => (
                <div
                    key={i}
                    className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2"
                >
                    <Pick
                        label={label}
                        value={r.from}
                        options={sources}
                        disabled={!manage}
                        onChange={(from) => patch(i, { from })}
                    />
                    <ArrowRight className="size-4 text-muted-foreground" />
                    <Pick
                        label={t('departments.transfer.department')}
                        value={r.to}
                        options={departments}
                        disabled={!manage}
                        onChange={(to) => patch(i, { to })}
                    />
                    <div className="flex">
                        {manage && ordered && (
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={t('departments.routing.up')}
                                disabled={i === 0}
                                onClick={() =>
                                    onChange(moveMethod(rules, i, -1))
                                }
                            >
                                <ArrowUp />
                            </Button>
                        )}
                        {manage && (
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={t('common.remove')}
                                onClick={() =>
                                    onChange(rules.filter((_, j) => j !== i))
                                }
                            >
                                <Trash2 />
                            </Button>
                        )}
                    </div>
                </div>
            ))}
            {manage && next && defaultTo && (
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                        onChange([...rules, { from: next.id, to: defaultTo }])
                    }
                >
                    <Plus /> {t('departments.routing.addRule')}
                </Button>
            )}
            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
        </div>
    );
}

function Pick({
    label,
    value,
    options,
    disabled,
    onChange,
}: {
    label: string;
    value: string;
    options: { id: string; name: string }[];
    disabled: boolean;
    onChange: (id: string) => void;
}) {
    return (
        <Select value={value} disabled={disabled} onValueChange={onChange}>
            <SelectTrigger className="w-full bg-background" aria-label={label}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {options.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                        {o.name}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
