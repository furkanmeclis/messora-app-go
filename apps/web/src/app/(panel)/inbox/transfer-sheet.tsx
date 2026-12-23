'use client';

import { useEffect, useState, useTransition } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { newIdempotencyKey, notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { contactLabel } from '@/lib/contact-label';
import type { Conversation, Schemas } from '@/lib/types';
import {
    departmentPresenceAction,
    transferConversationAction,
} from '../departments/actions';
import { PersonAvatar } from '../departments/person-avatar';
import { useInboxDepartments } from './departments-context';

const ANYONE = '__anyone__';

/** Transfer to a department or a person in it; shows the API's real
 * result, never an optimistic one. */
export function TransferButton({ c }: { c: Conversation }) {
    const t = useT();
    const ctx = useInboxDepartments();
    const [open, setOpen] = useState(false);
    const [department, setDepartment] = useState('');
    const [person, setPerson] = useState(ANYONE);
    const [note, setNote] = useState('');
    const [members, setMembers] = useState<Schemas['DepartmentPresence'][]>([]);
    const [key, setKey] = useState(newIdempotencyKey);
    const [busy, start] = useTransition();
    useEffect(() => {
        if (!department) return;
        let live = true;
        void departmentPresenceAction(department).then((r) => {
            if (live && r.ok) setMembers(r.data);
        });
        return () => {
            live = false;
        };
    }, [department]);
    if (!ctx || !ctx.canTransfer || c.access === 'read_only') return null;
    const targets = ctx.departments.filter((d) => d.id !== c.department?.id);
    const submit = () =>
        start(async () => {
            const r = await transferConversationAction(
                c.id,
                {
                    department_id: department,
                    ...(person !== ANYONE ? { assignee_id: person } : {}),
                    ...(note.trim() ? { note: note.trim() } : {}),
                },
                key,
            );
            if (!r.ok) {
                notify(r);
                return;
            }
            notify({
                ok: true,
                data: undefined,
                message: t('departments.transfer.done', {
                    name: r.data.transfer.to_department?.name ?? '',
                }),
            });
            setOpen(false);
            setNote('');
            setPerson(ANYONE);
            setDepartment('');
            setKey(newIdempotencyKey());
        });
    return (
        <Sheet open={open} onOpenChange={setOpen}>
            <Button
                variant="outline"
                size="sm"
                onClick={() => setOpen(true)}
                data-testid="transfer-open"
            >
                <ArrowRightLeft />
                <span className="sr-only sm:not-sr-only">
                    {t('departments.transfer.title')}
                </span>
            </Button>
            <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-md">
                <SheetHeader>
                    <SheetTitle>{t('departments.transfer.title')}</SheetTitle>
                    <SheetDescription>
                        {t('departments.transfer.hint', {
                            name: contactLabel(t, c.contact),
                        })}
                    </SheetDescription>
                </SheetHeader>
                <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 pb-4">
                    <section className="space-y-2">
                        <h3 className="text-sm font-medium">
                            {t('departments.transfer.department')}
                        </h3>
                        {targets.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                                {t('departments.transfer.noTarget')}
                            </p>
                        ) : (
                            <RadioCards
                                aria-label={t(
                                    'departments.transfer.department',
                                )}
                                value={department}
                                onValueChange={(v) => {
                                    setDepartment(v);
                                    setPerson(ANYONE);
                                    setMembers([]);
                                }}
                                data-testid="transfer-department"
                            >
                                {targets.map((d) => (
                                    <RadioCard
                                        key={d.id}
                                        value={d.id}
                                        aria-label={d.name}
                                    >
                                        <span className="block font-medium">
                                            {d.name}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            @{d.code}
                                        </span>
                                    </RadioCard>
                                ))}
                            </RadioCards>
                        )}
                    </section>
                    {department && (
                        <section className="space-y-2">
                            <h3 className="text-sm font-medium">
                                {t('departments.transfer.person')}
                            </h3>
                            <RadioCards
                                aria-label={t('departments.transfer.person')}
                                value={person}
                                onValueChange={setPerson}
                                data-testid="transfer-person"
                            >
                                <RadioCard
                                    value={ANYONE}
                                    aria-label={t(
                                        'departments.transfer.anyone',
                                    )}
                                >
                                    {t('departments.transfer.anyone')}
                                </RadioCard>
                                {members.map((m) => (
                                    <RadioCard
                                        key={m.user_id}
                                        value={m.user_id}
                                        aria-label={m.name}
                                    >
                                        <span className="flex items-center gap-2">
                                            <PersonAvatar
                                                name={m.name}
                                                status={m.status}
                                                size="sm"
                                            />
                                            <span className="min-w-0 flex-1 truncate">
                                                {m.name}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {t(
                                                    `departments.status.${m.status}`,
                                                )}{' '}
                                                ·{' '}
                                                <span className="tabular-nums">
                                                    {m.open_count}
                                                </span>
                                            </span>
                                        </span>
                                    </RadioCard>
                                ))}
                            </RadioCards>
                        </section>
                    )}
                    <section className="space-y-2">
                        <Label htmlFor="transfer-note">
                            {t('departments.transfer.note')}
                        </Label>
                        <Textarea
                            id="transfer-note"
                            value={note}
                            maxLength={2000}
                            rows={4}
                            onChange={(e) => setNote(e.target.value)}
                        />
                    </section>
                </div>
                <SheetFooter className="flex-row justify-end border-t">
                    <Button variant="outline" onClick={() => setOpen(false)}>
                        {t('common.cancel')}
                    </Button>
                    <Button
                        disabled={busy || !department}
                        onClick={submit}
                        data-testid="transfer-submit"
                    >
                        {busy ? <Spinner /> : <ArrowRightLeft />}
                        {t('departments.transfer.submit')}
                    </Button>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}
