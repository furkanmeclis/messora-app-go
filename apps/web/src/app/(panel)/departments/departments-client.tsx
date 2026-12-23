'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { suggestCode } from '@/lib/departments';
import type { Schemas } from '@/lib/types';
import { Row, Section } from '../settings/section';
import {
    createDepartmentAction,
    saveDepartmentSettingsAction,
    setDefaultAction,
} from './actions';

type Department = Schemas['Department'];
type Visibility = Schemas['DepartmentTransferVisibility'];
const VISIBILITY: Visibility[] = ['nobody', 'transferrer', 'old_department'];

/** The departments list with the company settings. */
export function DepartmentsClient({
    departments,
    settings,
    manage,
}: {
    departments: Department[];
    settings: Schemas['DepartmentSettings'];
    manage: boolean;
}) {
    const t = useT();
    const active = departments.filter((d) => d.status === 'active');
    const archived = departments.filter((d) => d.status !== 'active');
    const table = (rows: Department[]) =>
        rows.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
                {t('departments.noDepartments')}
            </p>
        ) : (
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>{t('departments.fields.name')}</TableHead>
                        <TableHead>{t('departments.fields.code')}</TableHead>
                        <TableHead>
                            {t('departments.fields.assignmentMode')}
                        </TableHead>
                        <TableHead className="text-right">
                            {t('departments.membersTitle')}
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((d) => (
                        <TableRow key={d.id} data-testid="department-row">
                            <TableCell>
                                <Link
                                    className="font-medium hover:underline"
                                    href={`/departments/${d.id}`}
                                >
                                    {d.name}
                                </Link>{' '}
                                {d.is_default && (
                                    <Badge variant="secondary">
                                        {t('departments.isDefault')}
                                    </Badge>
                                )}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                                @{d.code}
                            </TableCell>
                            <TableCell>
                                {t(
                                    `departments.assignment.${d.assignment_mode}`,
                                )}
                            </TableCell>
                            <TableCell className="text-right">
                                {d.member_count}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        );
    return (
        <div className="space-y-6">
            <div className="flex justify-end">
                {manage && <NewDepartment />}
            </div>
            <Tabs defaultValue="active">
                <TabsList>
                    <TabsTrigger value="active">
                        {t('departments.active')} ({active.length})
                    </TabsTrigger>
                    <TabsTrigger value="archived">
                        {t('departments.archived')} ({archived.length})
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="active">{table(active)}</TabsContent>
                <TabsContent value="archived">{table(archived)}</TabsContent>
            </Tabs>
            {manage && <CompanySettings settings={settings} active={active} />}
        </div>
    );
}

function NewDepartment() {
    const t = useT();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [touched, setTouched] = useState(false);
    const [description, setDescription] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, start] = useTransition();
    const submit = () =>
        start(async () => {
            const r = await createDepartmentAction({ name, code, description });
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setOpen(false);
                router.push(`/departments/${r.data.id}`);
            }
        });
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <Button onClick={() => setOpen(true)}>
                <Plus /> {t('departments.new')}
            </Button>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('departments.new')}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-3">
                    <label className="grid gap-1 text-sm">
                        {t('departments.fields.name')}
                        <Input
                            value={name}
                            maxLength={80}
                            onChange={(e) => {
                                setName(e.target.value);
                                if (!touched)
                                    setCode(suggestCode(e.target.value));
                            }}
                        />
                        {errors.name && (
                            <span className="text-destructive">
                                {errors.name}
                            </span>
                        )}
                    </label>
                    <label className="grid gap-1 text-sm">
                        {t('departments.fields.code')}
                        <Input
                            value={code}
                            maxLength={32}
                            onChange={(e) => {
                                setTouched(true);
                                setCode(suggestCode(e.target.value));
                            }}
                        />
                        <span className="text-xs text-muted-foreground">
                            {t('departments.fields.codeHint')}
                        </span>
                        {errors.code && (
                            <span className="text-destructive">
                                {errors.code}
                            </span>
                        )}
                    </label>
                    <label className="grid gap-1 text-sm">
                        {t('departments.fields.description')}
                        <Textarea
                            value={description}
                            maxLength={500}
                            rows={3}
                            onChange={(e) => setDescription(e.target.value)}
                        />
                        <span className="text-xs text-muted-foreground">
                            {t('departments.fields.descriptionHint')}
                        </span>
                    </label>
                </div>
                <DialogFooter>
                    <Button
                        disabled={busy || !name.trim() || code.length < 2}
                        onClick={submit}
                    >
                        {t('common.create')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function CompanySettings({
    settings,
    active,
}: {
    settings: Schemas['DepartmentSettings'];
    active: Department[];
}) {
    const t = useT();
    const [server, setServer] = useState(settings);
    const [visibility, setVisibility] = useState(settings.transfer_visibility);
    const [def, setDef] = useState(settings.default_department_id ?? '');
    const [saving, start] = useTransition();
    const dirty =
        visibility !== server.transfer_visibility ||
        def !== (server.default_department_id ?? '');
    const save = () =>
        start(async () => {
            if (def && def !== server.default_department_id) {
                const d = await setDefaultAction(def);
                if (!d.ok) {
                    notify(d);
                    return;
                }
            }
            const r = await saveDepartmentSettingsAction({
                transfer_visibility: visibility,
            });
            if (notify(r)) setServer(r.data);
        });
    return (
        <Section
            title={t('departments.settingsTitle')}
            dirty={dirty}
            saving={saving}
            onSave={save}
            onReset={() => {
                setVisibility(server.transfer_visibility);
                setDef(server.default_department_id ?? '');
            }}
        >
            <Row
                label={t('departments.defaultDepartment')}
                hint={t('departments.defaultHint')}
            >
                <Select value={def} onValueChange={setDef}>
                    <SelectTrigger className="w-64">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {active.map((d) => (
                            <SelectItem key={d.id} value={d.id}>
                                {d.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </Row>
            <Row label={t('departments.transferVisibility')}>
                <Select
                    value={visibility}
                    onValueChange={(v) => setVisibility(v as Visibility)}
                >
                    <SelectTrigger className="w-80">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {VISIBILITY.map((v) => (
                            <SelectItem key={v} value={v}>
                                {t(`departments.visibility.${v}`)}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </Row>
        </Section>
    );
}
