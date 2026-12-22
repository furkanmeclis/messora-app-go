'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { notify } from '@/components/notify';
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
import { Row, Section } from '../../settings/section';
import { saveRoutingAction } from '../actions';

type Routing = Schemas['DepartmentRouting'];
type Department = Schemas['Department'];

/** The routing chain editor. */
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
    const save = () =>
        start(async () => {
            const r = await saveRoutingAction(v);
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setServer(r.data);
                setV(r.data);
            }
        });
    const deptSelect = (value: string, onChange: (id: string) => void) => (
        <Select value={value} disabled={!manage} onValueChange={onChange}>
            <SelectTrigger className="w-56">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                        {d.name}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
    const firstDept = departments[0]?.id ?? '';
    return (
        <div className="max-w-3xl space-y-6">
            <Section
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
                <ol className="space-y-2" data-testid="routing-chain">
                    {v.methods.map((m, i) => (
                        <li
                            key={m.method}
                            className="flex items-center gap-3 rounded-xl border p-3 text-sm"
                        >
                            <Switch
                                checked={m.enabled}
                                disabled={
                                    !manage ||
                                    (m.method === 'ai' &&
                                        !aiAvailable &&
                                        !m.enabled)
                                }
                                aria-label={t(
                                    `departments.routing.methods.${m.method}`,
                                )}
                                onCheckedChange={(on) =>
                                    setV((x) => ({
                                        ...x,
                                        methods: x.methods.map((y) =>
                                            y.method === m.method
                                                ? { ...y, enabled: on }
                                                : y,
                                        ),
                                    }))
                                }
                            />
                            <div className="min-w-0 flex-1">
                                <div>
                                    {t(
                                        `departments.routing.methods.${m.method}`,
                                    )}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                    {m.method === 'ai' && !aiAvailable
                                        ? t('departments.routing.aiUnavailable')
                                        : t(
                                              `departments.routing.methodHints.${m.method}`,
                                          )}
                                    {m.method === 'external' && (
                                        <>
                                            {' '}
                                            <Link
                                                className="underline"
                                                href="/departments/classifier"
                                            >
                                                {t(
                                                    'departments.routing.externalSetup',
                                                )}
                                            </Link>
                                        </>
                                    )}
                                </div>
                            </div>
                            {manage && (
                                <>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={t('departments.routing.up')}
                                        disabled={i === 0}
                                        onClick={() =>
                                            setV((x) => ({
                                                ...x,
                                                methods: moveMethod(
                                                    x.methods,
                                                    i,
                                                    -1,
                                                ),
                                            }))
                                        }
                                    >
                                        <ArrowUp />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={t(
                                            'departments.routing.down',
                                        )}
                                        disabled={i === v.methods.length - 1}
                                        onClick={() =>
                                            setV((x) => ({
                                                ...x,
                                                methods: moveMethod(
                                                    x.methods,
                                                    i,
                                                    1,
                                                ),
                                            }))
                                        }
                                    >
                                        <ArrowDown />
                                    </Button>
                                </>
                            )}
                        </li>
                    ))}
                </ol>
                <p className="text-xs text-muted-foreground">
                    {t('departments.routing.defaultLast')}
                </p>
                <Row
                    label={t('departments.routing.threshold')}
                    hint={t('departments.routing.thresholdHint')}
                >
                    <div className="flex items-center gap-3">
                        <Slider
                            className="w-56"
                            min={0.5}
                            max={0.95}
                            step={0.05}
                            disabled={!manage}
                            value={[v.ai_threshold]}
                            onValueChange={([x]) =>
                                setV((y) => ({
                                    ...y,
                                    ai_threshold: x ?? y.ai_threshold,
                                }))
                            }
                        />
                        <span className="w-12 text-sm tabular-nums">
                            {Math.round(v.ai_threshold * 100)}%
                        </span>
                    </div>
                </Row>
                <Row label={t('departments.routing.numberRules')}>
                    <div className="space-y-2">
                        {v.number_rules.map((r, i) => (
                            <div
                                key={i}
                                className="flex flex-wrap items-center gap-2"
                            >
                                <Select
                                    value={r.phone_number_id}
                                    disabled={!manage}
                                    onValueChange={(id) =>
                                        setV((x) => ({
                                            ...x,
                                            number_rules: x.number_rules.map(
                                                (y, j) =>
                                                    j === i
                                                        ? {
                                                              ...y,
                                                              phone_number_id:
                                                                  id,
                                                          }
                                                        : y,
                                            ),
                                        }))
                                    }
                                >
                                    <SelectTrigger className="w-56">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {numbers.map((n) => (
                                            <SelectItem key={n.id} value={n.id}>
                                                {n.display_phone_number}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                →
                                {deptSelect(r.department_id, (id) =>
                                    setV((x) => ({
                                        ...x,
                                        number_rules: x.number_rules.map(
                                            (y, j) =>
                                                j === i
                                                    ? {
                                                          ...y,
                                                          department_id: id,
                                                      }
                                                    : y,
                                        ),
                                    })),
                                )}
                                {manage && (
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={t(
                                            'departments.removeMember',
                                        )}
                                        onClick={() =>
                                            setV((x) => ({
                                                ...x,
                                                number_rules:
                                                    x.number_rules.filter(
                                                        (_, j) => j !== i,
                                                    ),
                                            }))
                                        }
                                    >
                                        <Trash2 />
                                    </Button>
                                )}
                            </div>
                        ))}
                        {manage && numbers[0] && firstDept && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    setV((x) => ({
                                        ...x,
                                        number_rules: [
                                            ...x.number_rules,
                                            {
                                                phone_number_id:
                                                    numbers[0]?.id ?? '',
                                                department_id: firstDept,
                                            },
                                        ],
                                    }))
                                }
                            >
                                <Plus /> {t('departments.routing.addRule')}
                            </Button>
                        )}
                        {errors.number_rules && (
                            <p className="text-sm text-destructive">
                                {errors.number_rules}
                            </p>
                        )}
                    </div>
                </Row>
                <Row label={t('departments.routing.tagRules')}>
                    <div className="space-y-2">
                        {v.tag_rules.map((r, i) => (
                            <div
                                key={i}
                                className="flex flex-wrap items-center gap-2"
                            >
                                <Select
                                    value={r.tag_id}
                                    disabled={!manage}
                                    onValueChange={(id) =>
                                        setV((x) => ({
                                            ...x,
                                            tag_rules: x.tag_rules.map(
                                                (y, j) =>
                                                    j === i
                                                        ? { ...y, tag_id: id }
                                                        : y,
                                            ),
                                        }))
                                    }
                                >
                                    <SelectTrigger className="w-56">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {tags.map((g) => (
                                            <SelectItem key={g.id} value={g.id}>
                                                {g.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                →
                                {deptSelect(r.department_id, (id) =>
                                    setV((x) => ({
                                        ...x,
                                        tag_rules: x.tag_rules.map((y, j) =>
                                            j === i
                                                ? { ...y, department_id: id }
                                                : y,
                                        ),
                                    })),
                                )}
                                {manage && (
                                    <>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={t(
                                                'departments.routing.up',
                                            )}
                                            disabled={i === 0}
                                            onClick={() =>
                                                setV((x) => ({
                                                    ...x,
                                                    tag_rules: moveMethod(
                                                        x.tag_rules,
                                                        i,
                                                        -1,
                                                    ),
                                                }))
                                            }
                                        >
                                            <ArrowUp />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={t(
                                                'departments.removeMember',
                                            )}
                                            onClick={() =>
                                                setV((x) => ({
                                                    ...x,
                                                    tag_rules:
                                                        x.tag_rules.filter(
                                                            (_, j) => j !== i,
                                                        ),
                                                }))
                                            }
                                        >
                                            <Trash2 />
                                        </Button>
                                    </>
                                )}
                            </div>
                        ))}
                        {manage && tags[0] && firstDept && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    setV((x) => ({
                                        ...x,
                                        tag_rules: [
                                            ...x.tag_rules,
                                            {
                                                tag_id: tags[0]?.id ?? '',
                                                department_id: firstDept,
                                            },
                                        ],
                                    }))
                                }
                            >
                                <Plus /> {t('departments.routing.addRule')}
                            </Button>
                        )}
                        {errors.tag_rules && (
                            <p className="text-sm text-destructive">
                                {errors.tag_rules}
                            </p>
                        )}
                    </div>
                </Row>
            </Section>
        </div>
    );
}
