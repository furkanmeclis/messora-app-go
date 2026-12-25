'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NumberField } from '@/components/ui/number-field';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import {
    businessHoursValid,
    WEEKDAYS,
    type BusinessHours,
} from '@/lib/departments';
import type { Schemas } from '@/lib/types';
import { AssignmentCards } from '../../new-department';
import { Row, Section } from '../../../settings/section';
import {
    archiveDepartmentAction,
    deleteDepartmentAction,
    restoreDepartmentAction,
    updateDepartmentAction,
} from '../../actions';

type Department = Schemas['Department'];
type Mode = Schemas['DepartmentAssignmentMode'];
type Reopen = Schemas['DepartmentReopenRule'];
const REOPEN: Reopen[] = ['same', 'window', 'reroute'];
const NO_PROFILE = '__none__';

type Form = {
    name: string;
    description: string;
    assignment_mode: Mode;
    member_cap: string;
    hours: BusinessHours | null;
    reopen_rule: Reopen;
    reopen_days: number;
    ai_profile_id: string;
};

const formOf = (d: Department): Form => ({
    name: d.name,
    description: d.description,
    assignment_mode: d.assignment_mode,
    member_cap: d.member_cap === null ? '' : String(d.member_cap),
    hours: (d.business_hours as BusinessHours | null) ?? null,
    reopen_rule: d.reopen_rule,
    reopen_days: d.reopen_days,
    ai_profile_id: d.ai_profile_id ?? NO_PROFILE,
});

/** A department's settings: name, assignment, business hours, archive. */
export function DepartmentSettings({
    department,
    departments,
    profiles,
    manage,
    admin,
}: {
    department: Department;
    departments: Department[];
    profiles: Schemas['AIProfile'][] | null;
    manage: boolean;
    admin: boolean;
}) {
    const t = useT();
    const [server, setServer] = useState(department);
    const [f, setF] = useState(() => formOf(department));
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, start] = useTransition();
    const hoursError = businessHoursValid(f.hours);
    // One form in two cards: each shows its save bar for its own changes,
    // and saving sends both.
    const saved = formOf(server);
    const hoursDirty = JSON.stringify(f.hours) !== JSON.stringify(saved.hours);
    const dirty =
        JSON.stringify({ ...f, hours: null }) !==
        JSON.stringify({ ...saved, hours: null });
    const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));

    const save = () =>
        start(async () => {
            const cap = f.member_cap.trim();
            const hasHours =
                f.hours &&
                WEEKDAYS.some((d) => (f.hours?.[d] ?? []).length > 0);
            const r = await updateDepartmentAction(server.id, {
                name: f.name.trim(),
                description: f.description.trim(),
                assignment_mode: f.assignment_mode,
                ...(cap
                    ? { member_cap: Number(cap) }
                    : { clear_member_cap: true }),
                ...(hasHours
                    ? { business_hours: f.hours as Record<string, unknown> }
                    : { clear_business_hours: true }),
                reopen_rule: f.reopen_rule,
                reopen_days: f.reopen_days,
                ...(f.ai_profile_id === NO_PROFILE
                    ? { clear_ai_profile: true }
                    : { ai_profile_id: f.ai_profile_id }),
            });
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setServer({ ...r.data, members: server.members });
                setF(formOf(r.data));
            }
        });

    const setSpan = (
        day: (typeof WEEKDAYS)[number],
        i: number,
        k: 'start' | 'end',
        v: string,
    ) =>
        set({
            hours: {
                ...(f.hours ?? {}),
                [day]: (f.hours?.[day] ?? []).map((s, j) =>
                    j === i ? { ...s, [k]: v } : s,
                ),
            },
        });

    const saveBar = {
        readOnly: !manage,
        saving,
        onSave: hoursError ? undefined : save,
        onReset: () => {
            setF(formOf(server));
            setErrors({});
        },
    };

    return (
        <div className="max-w-3xl space-y-6">
            <Section
                title={t('departments.tabSettings')}
                dirty={dirty}
                {...saveBar}
            >
                <Row label={t('departments.fields.name')}>
                    <Input
                        value={f.name}
                        maxLength={80}
                        disabled={!manage}
                        onChange={(e) => set({ name: e.target.value })}
                    />
                </Row>
                <Row
                    label={t('departments.fields.description')}
                    hint={t('departments.fields.descriptionHint')}
                >
                    <Textarea
                        value={f.description}
                        maxLength={500}
                        rows={3}
                        disabled={!manage}
                        onChange={(e) => set({ description: e.target.value })}
                    />
                </Row>
                <Row label={t('departments.fields.assignmentMode')}>
                    <AssignmentCards
                        value={f.assignment_mode}
                        disabled={!manage}
                        onChange={(m) => set({ assignment_mode: m })}
                    />
                </Row>
                <Row
                    label={t('departments.fields.memberCap')}
                    hint={t('departments.fields.memberCapHint')}
                >
                    <Input
                        className="w-24"
                        inputMode="numeric"
                        value={f.member_cap}
                        disabled={!manage}
                        onChange={(e) =>
                            set({
                                member_cap: e.target.value.replace(/\D/g, ''),
                            })
                        }
                    />
                    {errors.member_cap && (
                        <p className="text-sm text-destructive">
                            {errors.member_cap}
                        </p>
                    )}
                </Row>
                <Row label={t('departments.fields.reopenRule')}>
                    <div className="flex flex-wrap items-center gap-2">
                        <Select
                            value={f.reopen_rule}
                            disabled={!manage}
                            onValueChange={(v) =>
                                set({ reopen_rule: v as Reopen })
                            }
                        >
                            <SelectTrigger className="w-full sm:w-80">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {REOPEN.map((r) => (
                                    <SelectItem key={r} value={r}>
                                        {t(`departments.reopen.${r}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {f.reopen_rule === 'window' && (
                            <label className="flex items-center gap-2 text-sm">
                                <NumberField
                                    className="w-28"
                                    min={1}
                                    max={365}
                                    value={f.reopen_days}
                                    disabled={!manage}
                                    onValueChange={(n) =>
                                        set({ reopen_days: n ?? 1 })
                                    }
                                />
                                {t('departments.fields.reopenDays')}
                            </label>
                        )}
                    </div>
                </Row>
                <Row label={t('departments.fields.aiProfile')}>
                    <Select
                        value={f.ai_profile_id}
                        disabled={!manage || profiles === null}
                        onValueChange={(v) => set({ ai_profile_id: v })}
                    >
                        <SelectTrigger className="w-full sm:w-80">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={NO_PROFILE}>
                                {t('departments.fields.aiProfileNone')}
                            </SelectItem>
                            {(profiles ?? []).map((p) => (
                                <SelectItem key={p.id} value={p.id}>
                                    {p.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Row>
            </Section>
            <Section
                title={t('departments.fields.businessHours')}
                description={t('departments.fields.businessHoursHint')}
                dirty={hoursDirty}
                {...saveBar}
            >
                <div className="divide-y" data-testid="business-hours">
                    {WEEKDAYS.map((day) => {
                        const anyHours = WEEKDAYS.some(
                            (d) => (f.hours?.[d] ?? []).length > 0,
                        );
                        const spans = f.hours?.[day] ?? [];
                        return (
                            <div
                                key={day}
                                className="flex min-h-12 flex-wrap items-center gap-2 py-2 text-sm"
                            >
                                <span className="w-28 font-medium">
                                    {t(`departments.hours.days.${day}`)}
                                </span>
                                {spans.length === 0 && (
                                    <span className="text-muted-foreground">
                                        {t(
                                            anyHours
                                                ? 'departments.hours.closed'
                                                : 'departments.hours.always',
                                        )}
                                    </span>
                                )}
                                {spans.map((s, i) => (
                                    <span
                                        key={i}
                                        className="flex items-center gap-1"
                                    >
                                        <Input
                                            className="w-20"
                                            value={s.start}
                                            disabled={!manage}
                                            onChange={(e) =>
                                                setSpan(
                                                    day,
                                                    i,
                                                    'start',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        –
                                        <Input
                                            className="w-20"
                                            value={s.end}
                                            disabled={!manage}
                                            onChange={(e) =>
                                                setSpan(
                                                    day,
                                                    i,
                                                    'end',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        {manage && (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                aria-label={t(
                                                    'departments.hours.removeSpan',
                                                )}
                                                onClick={() =>
                                                    set({
                                                        hours: {
                                                            ...(f.hours ?? {}),
                                                            [day]: spans.filter(
                                                                (_, j) =>
                                                                    j !== i,
                                                            ),
                                                        },
                                                    })
                                                }
                                            >
                                                <Trash2 />
                                            </Button>
                                        )}
                                    </span>
                                ))}
                                {manage && spans.length < 3 && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() =>
                                            set({
                                                hours: {
                                                    ...(f.hours ?? {}),
                                                    [day]: [
                                                        ...spans,
                                                        {
                                                            start: '09:00',
                                                            end: '18:00',
                                                        },
                                                    ],
                                                },
                                            })
                                        }
                                    >
                                        <Plus />{' '}
                                        {t('departments.hours.addSpan')}
                                    </Button>
                                )}
                            </div>
                        );
                    })}
                    {(hoursError || errors.business_hours) && (
                        <p role="alert" className="text-sm text-destructive">
                            {hoursError
                                ? t(`departments.hours.errors.${hoursError}`)
                                : errors.business_hours}
                        </p>
                    )}
                </div>
            </Section>
            {admin && <Archive department={server} departments={departments} />}
        </div>
    );
}

function Archive({
    department,
    departments,
}: {
    department: Department;
    departments: Department[];
}) {
    const t = useT();
    const ask = useConfirm();
    const router = useRouter();
    const targets = departments.filter(
        (d) => d.id !== department.id && d.status === 'active',
    );
    const [target, setTarget] = useState<string>(
        department.is_default ? (targets[0]?.id ?? '') : '',
    );
    const [busy, start] = useTransition();
    const archived = department.status !== 'active';
    const archive = () =>
        start(async () => {
            if (
                !(await ask({
                    title: t('departments.archive.confirm', {
                        name: department.name,
                    }),
                    description: target
                        ? t('departments.archive.confirmTo', {
                              target:
                                  targets.find((d) => d.id === target)?.name ??
                                  '',
                          })
                        : t('departments.archive.confirmEmpty'),
                    confirmLabel: t('departments.archive.action'),
                    destructive: true,
                }))
            )
                return;
            const r = await archiveDepartmentAction(
                department.id,
                target || null,
            );
            if (!r.ok) {
                notify(
                    r.code === 'DEPARTMENT_HAS_OPEN_CONVERSATIONS'
                        ? {
                              ...r,
                              message: t('departments.archive.chooseTarget'),
                          }
                        : r,
                );
                return;
            }
            notify({
                ok: true,
                data: undefined,
                message: t('departments.archive.done', {
                    name: department.name,
                    conversations: r.data.moved_conversations,
                    tickets: r.data.moved_tickets,
                }),
            });
            router.refresh();
        });
    const restore = () =>
        start(async () => {
            if (notify(await restoreDepartmentAction(department.id)))
                router.refresh();
        });
    const remove = () =>
        start(async () => {
            if (
                !(await ask({
                    title: t('departments.archive.deleteConfirm', {
                        name: department.name,
                    }),
                    destructive: true,
                }))
            )
                return;
            if (notify(await deleteDepartmentAction(department.id)))
                router.push('/departments');
        });
    return (
        <Section
            title={t('departments.archive.title')}
            description={t('departments.archive.hint')}
        >
            {!archived ? (
                <div className="flex flex-wrap items-center gap-2">
                    <Select value={target} onValueChange={setTarget}>
                        <SelectTrigger className="w-64">
                            <SelectValue
                                placeholder={t('departments.archive.target')}
                            />
                        </SelectTrigger>
                        <SelectContent>
                            {targets.map((d) => (
                                <SelectItem key={d.id} value={d.id}>
                                    {d.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button
                        variant="destructive"
                        disabled={busy || (department.is_default && !target)}
                        onClick={archive}
                    >
                        {t('departments.archive.action')}
                    </Button>
                </div>
            ) : (
                <Button variant="outline" disabled={busy} onClick={restore}>
                    {t('departments.archive.restore')}
                </Button>
            )}
            {!department.is_default && (
                <div className="space-y-1">
                    <Button
                        variant="ghost"
                        className="text-destructive"
                        disabled={busy}
                        onClick={remove}
                    >
                        {t('departments.archive.delete')}
                    </Button>
                    <p className="text-xs text-muted-foreground">
                        {t('departments.archive.deleteHint')}
                    </p>
                </div>
            )}
        </Section>
    );
}
