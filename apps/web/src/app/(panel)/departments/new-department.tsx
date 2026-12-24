'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { suggestCode } from '@/lib/departments';
import type { Schemas } from '@/lib/types';
import { Row } from '../settings/section';
import { createDepartmentAction } from './actions';

type Mode = Schemas['DepartmentAssignmentMode'];
const MODES: Mode[] = ['pool', 'round_robin', 'least_busy'];

/** "New department": a side panel; the new department opens afterwards, so
 * its members come next. */
export function NewDepartment() {
    const t = useT();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [touched, setTouched] = useState(false);
    const [description, setDescription] = useState('');
    const [mode, setMode] = useState<Mode>('pool');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, start] = useTransition();
    const ready = name.trim() !== '' && code.length >= 2;
    const reset = () => {
        setName('');
        setCode('');
        setTouched(false);
        setDescription('');
        setMode('pool');
        setErrors({});
    };
    const submit = () =>
        start(async () => {
            const r = await createDepartmentAction({
                name: name.trim(),
                code,
                description: description.trim(),
                assignment_mode: mode,
            });
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setOpen(false);
                reset();
                router.push(`/departments/${r.data.id}`);
            }
        });
    return (
        <Sheet open={open} onOpenChange={setOpen}>
            <Button onClick={() => setOpen(true)} data-testid="new-department">
                <Plus /> {t('departments.new')}
            </Button>
            <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-md">
                <SheetHeader className="border-b pr-12">
                    <SheetTitle>{t('departments.new')}</SheetTitle>
                    <SheetDescription>
                        {t('departments.newHint')}
                    </SheetDescription>
                </SheetHeader>
                <form
                    id="new-department"
                    className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (ready && !busy) submit();
                    }}
                >
                    <Row
                        label={t('departments.fields.name')}
                        htmlFor="department-name"
                    >
                        <Input
                            id="department-name"
                            autoFocus
                            value={name}
                            maxLength={80}
                            aria-invalid={!!errors.name}
                            onChange={(e) => {
                                setName(e.target.value);
                                if (!touched)
                                    setCode(suggestCode(e.target.value));
                            }}
                        />
                        {errors.name && (
                            <p className="text-sm text-destructive">
                                {errors.name}
                            </p>
                        )}
                    </Row>
                    <Row
                        label={t('departments.fields.code')}
                        hint={t('departments.fields.codeHint')}
                        htmlFor="department-code"
                    >
                        <Input
                            id="department-code"
                            className="font-mono"
                            value={code}
                            maxLength={32}
                            aria-invalid={!!errors.code}
                            onChange={(e) => {
                                setTouched(true);
                                setCode(suggestCode(e.target.value));
                            }}
                        />
                        {errors.code && (
                            <p className="text-sm text-destructive">
                                {errors.code}
                            </p>
                        )}
                    </Row>
                    <Row
                        label={t('departments.fields.description')}
                        hint={t('departments.fields.descriptionHint')}
                        htmlFor="department-description"
                    >
                        <Textarea
                            id="department-description"
                            value={description}
                            maxLength={500}
                            rows={3}
                            onChange={(e) => setDescription(e.target.value)}
                        />
                    </Row>
                    <Row label={t('departments.fields.assignmentMode')}>
                        <AssignmentCards value={mode} onChange={setMode} />
                    </Row>
                </form>
                <SheetFooter className="flex-row justify-end border-t">
                    <Button variant="ghost" onClick={() => setOpen(false)}>
                        {t('common.cancel')}
                    </Button>
                    <Button
                        type="submit"
                        form="new-department"
                        disabled={busy || !ready}
                    >
                        {t('common.create')}
                    </Button>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}

/** How a department's conversations reach its members. */
export function AssignmentCards({
    value,
    disabled,
    onChange,
}: {
    value: Mode;
    disabled?: boolean;
    onChange: (m: Mode) => void;
}) {
    const t = useT();
    return (
        <RadioCards
            value={value}
            disabled={disabled}
            aria-label={t('departments.fields.assignmentMode')}
            onValueChange={(v) => onChange(v as Mode)}
        >
            {MODES.map((m) => (
                <RadioCard key={m} value={m}>
                    <span className="font-medium">
                        {t(`departments.assignmentShort.${m}`)}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                        {t(`departments.assignmentHint.${m}`)}
                    </span>
                </RadioCard>
            ))}
        </RadioCards>
    );
}
