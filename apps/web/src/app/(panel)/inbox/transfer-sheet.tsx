'use client';

import { useEffect, useState, useTransition } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { newIdempotencyKey, notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Sheet,
    SheetContent,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { statusTone } from '@/lib/inbox-departments';
import type { Conversation, Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    departmentPresenceAction,
    transferConversationAction,
} from '../departments/actions';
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
                <ArrowRightLeft /> {t('departments.transfer.title')}
            </Button>
            <SheetContent>
                <SheetHeader>
                    <SheetTitle>{t('departments.transfer.title')}</SheetTitle>
                </SheetHeader>
                <div className="grid gap-4 px-4">
                    <label className="grid gap-1.5 text-sm">
                        {t('departments.transfer.department')}
                        <Select
                            value={department}
                            onValueChange={(v) => {
                                setDepartment(v);
                                setPerson(ANYONE);
                                setMembers([]);
                            }}
                        >
                            <SelectTrigger data-testid="transfer-department">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {targets.map((d) => (
                                    <SelectItem key={d.id} value={d.id}>
                                        {d.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </label>
                    <label className="grid gap-1.5 text-sm">
                        {t('departments.transfer.person')}
                        <Select
                            value={person}
                            onValueChange={setPerson}
                            disabled={!department}
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ANYONE}>
                                    {t('departments.transfer.anyone')}
                                </SelectItem>
                                {members.map((m) => (
                                    <SelectItem
                                        key={m.user_id}
                                        value={m.user_id}
                                    >
                                        <span
                                            className={cn(
                                                'mr-1 inline-block size-2 rounded-full',
                                                statusTone(m.status),
                                            )}
                                        />
                                        {m.name} ·{' '}
                                        {t(`departments.status.${m.status}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </label>
                    <label className="grid gap-1.5 text-sm">
                        {t('departments.transfer.note')}
                        <Textarea
                            value={note}
                            maxLength={2000}
                            rows={3}
                            onChange={(e) => setNote(e.target.value)}
                        />
                    </label>
                </div>
                <SheetFooter>
                    <Button
                        disabled={busy || !department}
                        onClick={submit}
                        data-testid="transfer-submit"
                    >
                        {t('departments.transfer.submit')}
                    </Button>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}
