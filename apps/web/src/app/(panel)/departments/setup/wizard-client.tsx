'use client';

import type { MessageKey } from '@/i18n/translate';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useUnsaved } from '@/components/unsaved-guard';
import { useT } from '@/i18n/client';
import {
    canFinish,
    moveMethod,
    suggestCode,
    type WizardDepartment,
} from '@/lib/departments';
import type { Schemas, User } from '@/lib/types';
import {
    completeSetupAction,
    createDepartmentAction,
    saveRoutingAction,
    setDefaultAction,
    setMembersAction,
    setupStateAction,
    updateDepartmentAction,
} from '../actions';

type Department = Schemas['Department'];
type Method = Schemas['DepartmentRoutingMethod'];
type Step = 'ai' | 'departments' | 'members' | 'default' | 'routing' | 'review';
const STEPS: Step[] = [
    'ai',
    'departments',
    'members',
    'default',
    'routing',
    'review',
];

type Row = WizardDepartment & { codeTouched: boolean };

const fromDepartment = (d: Department): Row => ({
    key: d.id,
    id: d.id,
    name: d.name,
    code: d.code,
    description: d.description,
    leads: (d.members ?? [])
        .filter((m) => m.role === 'lead')
        .map((m) => m.user.id),
    members: (d.members ?? [])
        .filter((m) => m.role === 'member')
        .map((m) => m.user.id),
    codeTouched: true,
});

/** The setup wizard of Departments mode (departments spec D2). */
export function SetupWizard({
    departments,
    users,
    settings,
    routing,
    aiAvailable,
}: {
    departments: Department[];
    users: User[];
    settings: Schemas['DepartmentSettings'];
    routing: Schemas['DepartmentRouting'];
    aiAvailable: boolean;
}) {
    const t = useT();
    const [step, setStep] = useState<Step>('ai');
    const [aiReply, setAiReply] = useState<'on' | 'off'>(
        aiAvailable && settings.ai_reply_choice === 'on' ? 'on' : 'off',
    );
    const [rows, setRows] = useState<Row[]>(() =>
        departments.length > 0
            ? departments.map(fromDepartment)
            : [
                  {
                      key: 'new-1',
                      name: '',
                      code: '',
                      description: '',
                      leads: [],
                      members: [],
                      codeTouched: false,
                  },
              ],
    );
    const [defaultKey, setDefaultKey] = useState<string | null>(
        departments.find((d) => d.is_default)?.id ?? null,
    );
    const [methods, setMethods] = useState(routing.methods);
    const [busy, start] = useTransition();
    const [result, setResult] = useState<
        Schemas['DepartmentSetupResult'] | null
    >(null);
    useUnsaved(step !== 'ai' && !result);
    const [pending, setPending] = useState<number | null>(null);

    useEffect(() => {
        if (!result || pending === 0) return;
        const id = setInterval(async () => {
            const r = await setupStateAction();
            if (r.ok) setPending(r.data.backfill.pending);
        }, 3000);
        return () => clearInterval(id);
    }, [result, pending]);

    const index = STEPS.indexOf(step);
    // A new question takes the focus, so it is read out and the keyboard
    // goes on from there.
    const question = useRef<HTMLDivElement>(null);
    const first = useRef(true);
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        question.current?.focus();
    }, [step, result]);
    // The only department is the default without asking.
    const chosenDefault = rows.length === 1 ? rows[0]!.key : defaultKey;
    const update = (key: string, patch: Partial<Row>) =>
        setRows((rs) =>
            rs.map((r) => (r.key === key ? { ...r, ...patch } : r)),
        );
    const roleOf = (r: Row, user: string): 'none' | 'member' | 'lead' =>
        r.leads.includes(user)
            ? 'lead'
            : r.members.includes(user)
              ? 'member'
              : 'none';
    const setRole = (r: Row, user: string, role: 'none' | 'member' | 'lead') =>
        update(r.key, {
            leads:
                role === 'lead'
                    ? [...r.leads.filter((u) => u !== user), user]
                    : r.leads.filter((u) => u !== user),
            members:
                role === 'member'
                    ? [...r.members.filter((u) => u !== user), user]
                    : r.members.filter((u) => u !== user),
        });

    const stepValid = (s: Step): boolean => {
        switch (s) {
            case 'departments':
                return (
                    rows.length > 0 &&
                    rows.every(
                        (r) => r.name.trim() !== '' && r.code.length >= 2,
                    )
                );
            case 'members':
                return rows.every((r) => r.leads.length > 0);
            case 'default':
                return rows.some((r) => r.key === chosenDefault);
            case 'review':
                return canFinish({
                    departments: rows,
                    defaultKey: chosenDefault,
                });
            default:
                return true;
        }
    };

    const finish = () =>
        start(async () => {
            // Departments first (new ones get their ids), then members, the
            // default, the routing order and the setup itself.
            const saved: Row[] = [];
            for (const r of rows) {
                const body = {
                    name: r.name.trim(),
                    code: r.code,
                    description: r.description?.trim() ?? '',
                };
                const res = r.id
                    ? await updateDepartmentAction(r.id, body)
                    : await createDepartmentAction(body);
                if (!res.ok) {
                    notify(res);
                    return;
                }
                saved.push({ ...r, id: res.data.id });
            }
            setRows(saved);
            for (const r of saved) {
                const members = [
                    ...r.leads.map((u) => ({
                        user_id: u,
                        role: 'lead' as const,
                    })),
                    ...r.members.map((u) => ({
                        user_id: u,
                        role: 'member' as const,
                    })),
                ];
                if (
                    !notify(
                        await setMembersAction(r.id as string, members, true),
                    )
                )
                    return;
            }
            const def = saved.find((r) => r.key === chosenDefault);
            if (!def?.id) return;
            const d = await setDefaultAction(def.id);
            if (!d.ok) {
                notify(d);
                return;
            }
            const rt = await saveRoutingAction(
                {
                    methods,
                    number_rules: routing.number_rules,
                    tag_rules: routing.tag_rules,
                },
                true,
            );
            if (!notify(rt)) return;
            const c = await completeSetupAction({
                default_department_id: def.id,
                ai_reply: aiReply,
            });
            if (notify(c)) {
                setResult(c.data);
                const s = await setupStateAction();
                setPending(s.ok ? s.data.backfill.pending : 0);
            }
        });

    if (result) {
        return (
            <Card
                ref={question}
                tabIndex={-1}
                className="max-w-2xl outline-none"
                data-testid="departments-setup-done"
            >
                <CardHeader>
                    <CardTitle>{t('departments.wizard.done')}</CardTitle>
                    <CardDescription>
                        {t('departments.wizard.placed', {
                            placed: result.placed,
                        })}
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                    <p>{t('departments.wizard.byReason', result.by_reason)}</p>
                    {pending !== null && pending > 0 && (
                        <p aria-live="polite">
                            {t('departments.wizard.pending', { pending })}
                        </p>
                    )}
                    <Button asChild>
                        <Link href="/departments">
                            {t('departments.wizard.openDepartments')}
                        </Link>
                    </Button>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="max-w-3xl space-y-4">
            <ol
                className="flex flex-wrap gap-2 text-xs"
                aria-label={t('departments.setupTitle')}
            >
                {STEPS.map((s, i) => (
                    <li key={s}>
                        <Badge
                            variant={
                                s === step
                                    ? 'default'
                                    : i < index
                                      ? 'secondary'
                                      : 'outline'
                            }
                        >
                            {i + 1}. {t(`departments.wizard.steps.${s}`)}
                        </Badge>
                    </li>
                ))}
            </ol>
            <Card>
                <CardContent
                    ref={question}
                    tabIndex={-1}
                    role="group"
                    aria-label={t(`departments.wizard.steps.${step}`)}
                    className="space-y-4 outline-none"
                >
                    {step === 'ai' && (
                        <>
                            <h2 className="font-medium">
                                {t('departments.wizard.aiTitle')}
                            </h2>
                            <RadioCards
                                value={aiReply}
                                onValueChange={(v) =>
                                    setAiReply(v as 'on' | 'off')
                                }
                            >
                                <RadioCard
                                    value="on"
                                    disabled={!aiAvailable}
                                    data-testid="setup-ai-on"
                                >
                                    {t('departments.wizard.aiOn')}
                                </RadioCard>
                                <RadioCard
                                    value="off"
                                    data-testid="setup-ai-off"
                                >
                                    {t('departments.wizard.aiOff')}
                                </RadioCard>
                            </RadioCards>
                            {!aiAvailable && (
                                <Alert>
                                    <AlertDescription>
                                        {t('departments.wizard.aiNeedsAccess')}{' '}
                                        <Link href="/settings/ai">
                                            {t('departments.wizard.aiSettings')}
                                        </Link>
                                    </AlertDescription>
                                </Alert>
                            )}
                        </>
                    )}
                    {step === 'departments' && (
                        <>
                            <h2 className="font-medium">
                                {t('departments.wizard.departmentsTitle')}
                            </h2>
                            {rows.map((r) => (
                                <div
                                    key={r.key}
                                    className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2"
                                >
                                    <label className="grid gap-1 text-xs text-muted-foreground">
                                        {t('departments.fields.name')}
                                        <Input
                                            className="text-foreground"
                                            value={r.name}
                                            maxLength={80}
                                            onChange={(e) =>
                                                update(r.key, {
                                                    name: e.target.value,
                                                    ...(r.codeTouched
                                                        ? {}
                                                        : {
                                                              code: suggestCode(
                                                                  e.target
                                                                      .value,
                                                              ),
                                                          }),
                                                })
                                            }
                                        />
                                    </label>
                                    <label className="grid gap-1 text-xs text-muted-foreground">
                                        {t('departments.fields.code')}
                                        <Input
                                            className="text-foreground"
                                            value={r.code}
                                            maxLength={32}
                                            disabled={!!r.id}
                                            onChange={(e) =>
                                                update(r.key, {
                                                    code: suggestCode(
                                                        e.target.value,
                                                    ),
                                                    codeTouched: true,
                                                })
                                            }
                                        />
                                    </label>
                                    <label className="grid gap-1 text-xs text-muted-foreground sm:col-span-2">
                                        {t('departments.fields.description')}
                                        <Textarea
                                            className="text-foreground"
                                            value={r.description ?? ''}
                                            maxLength={500}
                                            rows={2}
                                            onChange={(e) =>
                                                update(r.key, {
                                                    description: e.target.value,
                                                })
                                            }
                                        />
                                        <span>
                                            {t(
                                                'departments.fields.descriptionHint',
                                            )}
                                        </span>
                                    </label>
                                    {!r.id && rows.length > 1 && (
                                        <div className="sm:col-span-2">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() =>
                                                    setRows((rs) =>
                                                        rs.filter(
                                                            (x) =>
                                                                x.key !== r.key,
                                                        ),
                                                    )
                                                }
                                            >
                                                <Trash2 />{' '}
                                                {t('departments.wizard.remove')}
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            ))}
                            <Button
                                variant="outline"
                                onClick={() =>
                                    setRows((rs) => [
                                        ...rs,
                                        {
                                            key: `new-${rs.length + 1}-${Date.now()}`,
                                            name: '',
                                            code: '',
                                            description: '',
                                            leads: [],
                                            members: [],
                                            codeTouched: false,
                                        },
                                    ])
                                }
                            >
                                <Plus /> {t('departments.wizard.add')}
                            </Button>
                        </>
                    )}
                    {step === 'members' && (
                        <>
                            <h2 className="font-medium">
                                {t('departments.wizard.membersTitle')}
                            </h2>
                            <p className="text-sm text-muted-foreground">
                                {t('departments.membersHint')}
                            </p>
                            {rows.map((r) => (
                                <div
                                    key={r.key}
                                    className="space-y-2 rounded-xl border p-3"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-medium">
                                            {r.name}
                                        </span>
                                        {r.leads.length === 0 && (
                                            <span className="text-xs text-muted-foreground">
                                                {t(
                                                    'departments.wizard.needsLead',
                                                )}
                                            </span>
                                        )}
                                    </div>
                                    <ul className="grid gap-1.5 sm:grid-cols-2">
                                        {users.map((u) => (
                                            <li
                                                key={u.id}
                                                className="flex items-center justify-between gap-3 text-sm"
                                            >
                                                <span className="truncate">
                                                    {u.name}
                                                </span>
                                                <Select
                                                    value={roleOf(r, u.id)}
                                                    onValueChange={(v) =>
                                                        setRole(
                                                            r,
                                                            u.id,
                                                            v as
                                                                | 'none'
                                                                | 'member'
                                                                | 'lead',
                                                        )
                                                    }
                                                >
                                                    <SelectTrigger
                                                        aria-label={`${u.name}: ${r.name}`}
                                                        className="w-48"
                                                        size="sm"
                                                    >
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="none">
                                                            {t(
                                                                'departments.wizard.notInIt',
                                                            )}
                                                        </SelectItem>
                                                        <SelectItem value="member">
                                                            {t(
                                                                'departments.roles.member',
                                                            )}
                                                        </SelectItem>
                                                        <SelectItem value="lead">
                                                            {t(
                                                                'departments.roles.lead',
                                                            )}
                                                        </SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </>
                    )}
                    {step === 'default' && (
                        <>
                            <h2 className="font-medium">
                                {t('departments.wizard.defaultTitle')}
                            </h2>
                            <RadioCards
                                value={chosenDefault ?? ''}
                                onValueChange={setDefaultKey}
                            >
                                {rows.map((r) => (
                                    <RadioCard key={r.key} value={r.key}>
                                        {r.name}
                                    </RadioCard>
                                ))}
                            </RadioCards>
                        </>
                    )}
                    {step === 'routing' && (
                        <>
                            <h2 className="font-medium">
                                {t('departments.wizard.routingTitle')}
                            </h2>
                            <ol className="space-y-2">
                                {methods.map((m, i) => (
                                    <li
                                        key={m.method}
                                        className="flex items-center gap-3 rounded-xl border p-3 text-sm"
                                    >
                                        <Switch
                                            checked={m.enabled}
                                            disabled={
                                                m.method === 'ai' &&
                                                !aiAvailable
                                            }
                                            onCheckedChange={(on) =>
                                                setMethods((ms) =>
                                                    ms.map((x) =>
                                                        x.method === m.method
                                                            ? {
                                                                  ...x,
                                                                  enabled: on,
                                                              }
                                                            : x,
                                                    ),
                                                )
                                            }
                                            aria-label={t(
                                                `departments.routing.methods.${m.method as Method}`,
                                            )}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div>
                                                {t(
                                                    `departments.routing.methods.${m.method as Method}`,
                                                )}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {m.method === 'ai' &&
                                                !aiAvailable
                                                    ? t(
                                                          'departments.routing.aiUnavailable',
                                                      )
                                                    : t(
                                                          `departments.routing.methodHints.${m.method as Method}`,
                                                      )}
                                            </div>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`${t('departments.routing.up')}: ${t(`departments.routing.methods.${m.method as Method}`)}`}
                                            disabled={i === 0}
                                            onClick={() =>
                                                setMethods((ms) =>
                                                    moveMethod(ms, i, -1),
                                                )
                                            }
                                        >
                                            <ArrowUp />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`${t('departments.routing.down')}: ${t(`departments.routing.methods.${m.method as Method}`)}`}
                                            disabled={i === methods.length - 1}
                                            onClick={() =>
                                                setMethods((ms) =>
                                                    moveMethod(ms, i, 1),
                                                )
                                            }
                                        >
                                            <ArrowDown />
                                        </Button>
                                    </li>
                                ))}
                            </ol>
                            <p className="text-xs text-muted-foreground">
                                {t('departments.routing.defaultLast')}
                            </p>
                        </>
                    )}
                    {step === 'review' && (
                        <>
                            <h2 className="font-medium">
                                {t('departments.wizard.reviewTitle')}
                            </h2>
                            <p className="text-sm text-muted-foreground">
                                {t('departments.wizard.reviewHint')}
                            </p>
                            <ul className="space-y-1 text-sm">
                                {rows.map((r) => (
                                    <li key={r.key}>
                                        <span className="font-medium">
                                            {r.name}
                                        </span>{' '}
                                        <span className="text-muted-foreground">
                                            @{r.code}
                                        </span>{' '}
                                        {r.key === chosenDefault && (
                                            <Badge variant="secondary">
                                                {t('departments.isDefault')}
                                            </Badge>
                                        )}{' '}
                                        <span className="text-muted-foreground">
                                            {t('departments.members', {
                                                count:
                                                    r.leads.length +
                                                    r.members.length,
                                            })}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            <dl className="space-y-2 border-t pt-3 text-sm">
                                <div>
                                    <dt className="text-muted-foreground">
                                        {t('departments.wizard.aiTitle')}
                                    </dt>
                                    <dd>
                                        {t(
                                            aiReply === 'on'
                                                ? 'departments.wizard.aiOn'
                                                : 'departments.wizard.aiOff',
                                        )}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-muted-foreground">
                                        {t('departments.wizard.routingTitle')}
                                    </dt>
                                    <dd>
                                        {methods
                                            .filter((m) => m.enabled)
                                            .map((m) =>
                                                t(
                                                    `departments.routing.methods.${m.method as Method}`,
                                                ),
                                            )
                                            .join(' → ') || '—'}
                                    </dd>
                                </div>
                            </dl>
                        </>
                    )}
                </CardContent>
            </Card>
            {!stepValid(step) && step !== 'review' && (
                <p
                    className="text-right text-sm text-muted-foreground"
                    role="status"
                >
                    {t(`departments.wizard.missing.${step}` as MessageKey)}
                </p>
            )}
            <div className="flex justify-between gap-2">
                <Button
                    variant="outline"
                    disabled={index === 0 || busy}
                    onClick={() => setStep(STEPS[index - 1] ?? 'ai')}
                >
                    {t('departments.wizard.back')}
                </Button>
                {step === 'review' ? (
                    <Button
                        disabled={!stepValid('review') || busy}
                        onClick={finish}
                        data-testid="departments-setup-finish"
                    >
                        {busy
                            ? t('departments.wizard.placing')
                            : t('departments.wizard.finish')}
                    </Button>
                ) : (
                    <Button
                        disabled={!stepValid(step)}
                        onClick={() => setStep(STEPS[index + 1] ?? 'review')}
                    >
                        {t('departments.wizard.next')}
                    </Button>
                )}
            </div>
        </div>
    );
}
