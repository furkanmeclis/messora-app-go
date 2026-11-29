'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    Eye,
    EyeOff,
    MessageSquarePlus,
    Pencil,
    Plus,
    Trash2,
} from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { DateTimePicker } from '@/components/ui/date-picker';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    addIncidentUpdateAction,
    createIncidentAction,
    deleteIncidentAction,
    updateIncidentAction,
} from '../../ops-actions';
import { ToneBadge } from '../ops-ui';

type Incident = Schemas['StatusIncident'];
type Kind = Schemas['StatusIncidentKind'];
type Status = Schemas['StatusIncidentStatus'];
type Impact = Schemas['StatusIncidentImpact'];
type ComponentKey = Schemas['StatusComponentKey'];

const COMPONENTS: ComponentKey[] = [
    'app',
    'api',
    'webhooks',
    'realtime',
    'email',
    'website',
];
const STATUSES: Record<Kind, Status[]> = {
    incident: ['investigating', 'identified', 'monitoring', 'resolved'],
    maintenance: ['scheduled', 'in_progress', 'completed'],
};
const IMPACTS: Impact[] = [
    'degraded',
    'partial_outage',
    'major_outage',
    'maintenance',
];

/** An ISO time as the value of a datetime-local input (browser time). */
function toLocal(iso?: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocal(v: string): string | undefined {
    if (!v) return undefined;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export function IncidentList({ incidents }: { incidents: Incident[] }) {
    const t = useT();
    const [editing, setEditing] = useState<Incident | 'new' | null>(null);
    const [updating, setUpdating] = useState<Incident | null>(null);
    return (
        <div className="grid gap-4" data-testid="status-incidents">
            <div>
                <Button onClick={() => setEditing('new')}>
                    <Plus />
                    {t('ops.incidents.create')}
                </Button>
            </div>
            {incidents.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('ops.incidents.empty')}
                </p>
            ) : (
                incidents.map((i) => (
                    <IncidentCard
                        key={i.id}
                        incident={i}
                        onEdit={() => setEditing(i)}
                        onUpdate={() => setUpdating(i)}
                    />
                ))
            )}
            {editing && (
                <IncidentDialog
                    incident={editing === 'new' ? null : editing}
                    onClose={() => setEditing(null)}
                />
            )}
            {updating && (
                <UpdateDialog
                    incident={updating}
                    onClose={() => setUpdating(null)}
                />
            )}
        </div>
    );
}

function IncidentCard({
    incident: i,
    onEdit,
    onUpdate,
}: {
    incident: Incident;
    onEdit: () => void;
    onUpdate: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const fmt = useFormatDateTime();
    const router = useRouter();
    const ask = useConfirm();
    const [pending, start] = useTransition();
    const text = (v: { tr: string; en: string }) =>
        locale === 'tr' ? v.tr : v.en;
    const publish = (published: boolean) =>
        start(async () => {
            if (notify(await updateIncidentAction(i.id, { published })))
                router.refresh();
        });
    const remove = async () => {
        const ok = await ask({
            title: t('ops.incidents.dialog.deleteTitle'),
            description: t('ops.incidents.dialog.deleteBody'),
            destructive: true,
        });
        if (!ok) return;
        start(async () => {
            if (notify(await deleteIncidentAction(i.id))) router.refresh();
        });
    };
    return (
        <Card data-testid="incident" data-incident-id={i.id}>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                <div className="grid gap-1.5">
                    <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                        {text(i.title)}
                        <Badge variant="outline">
                            {t(`ops.incidents.kind.${i.kind}`)}
                        </Badge>
                        <ToneBadge level={i.status}>
                            {t(`ops.incidents.status.${i.status}`)}
                        </ToneBadge>
                        <ToneBadge level={i.impact}>
                            {t(`ops.incidents.impact.${i.impact}`)}
                        </ToneBadge>
                        {i.published ? (
                            <Badge variant="secondary">
                                {t('ops.incidents.published')}
                            </Badge>
                        ) : (
                            <Badge variant="outline" data-testid="draft">
                                {t('ops.incidents.draft')}
                            </Badge>
                        )}
                        {i.auto && (
                            <Badge variant="outline">
                                {t('ops.incidents.auto')}
                            </Badge>
                        )}
                    </CardTitle>
                    <CardDescription>
                        {i.components
                            .map((c) => t(`ops.components.${c}`))
                            .join(', ')}{' '}
                        · {fmt(i.starts_at)}
                        {i.ends_at && ` → ${fmt(i.ends_at)}`}
                    </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => publish(!i.published)}
                    >
                        {i.published ? <EyeOff /> : <Eye />}
                        {i.published
                            ? t('ops.incidents.actions.unpublish')
                            : t('ops.incidents.actions.publish')}
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={onUpdate}
                    >
                        <MessageSquarePlus />
                        {t('ops.incidents.actions.update')}
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={onEdit}
                    >
                        <Pencil />
                        {t('ops.incidents.actions.edit')}
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={remove}
                        aria-label={t('ops.incidents.actions.delete')}
                    >
                        <Trash2 />
                    </Button>
                </div>
            </CardHeader>
            {i.updates.length > 0 && (
                <CardContent>
                    <ol className="grid gap-2 border-l pl-4">
                        {i.updates.map((u, n) => (
                            <li key={n} className="text-sm">
                                <span className="font-medium">
                                    {t(`ops.incidents.status.${u.status}`)}
                                </span>{' '}
                                <span className="text-muted-foreground">
                                    · {fmt(u.created_at)}
                                </span>
                                <p className="whitespace-pre-wrap">
                                    {text(u.body)}
                                </p>
                            </li>
                        ))}
                    </ol>
                </CardContent>
            )}
        </Card>
    );
}

function IncidentDialog({
    incident,
    onClose,
}: {
    incident: Incident | null;
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [kind, setKind] = useState<Kind>(incident?.kind ?? 'incident');
    const [status, setStatus] = useState<Status>(
        incident?.status ?? 'investigating',
    );
    const [impact, setImpact] = useState<Impact>(
        incident?.impact ?? 'degraded',
    );
    const [comps, setComps] = useState<ComponentKey[]>(
        incident?.components ?? [],
    );
    const [titleTr, setTitleTr] = useState(incident?.title.tr ?? '');
    const [titleEn, setTitleEn] = useState(incident?.title.en ?? '');
    const [startsAt, setStartsAt] = useState(toLocal(incident?.starts_at));
    const [endsAt, setEndsAt] = useState(toLocal(incident?.ends_at));
    const [msgTr, setMsgTr] = useState('');
    const [msgEn, setMsgEn] = useState('');
    const [published, setPublished] = useState(incident?.published ?? false);

    const changeKind = (k: Kind) => {
        setKind(k);
        setStatus(k === 'incident' ? 'investigating' : 'scheduled');
        if (k === 'maintenance') setImpact('maintenance');
    };
    const toggle = (c: ComponentKey, on: boolean) =>
        setComps((x) => (on ? [...x, c] : x.filter((y) => y !== c)));
    const submit = () =>
        start(async () => {
            if (comps.length === 0) {
                notify({
                    ok: false,
                    code: 'VALIDATION_ERROR',
                    message: t('ops.incidents.needComponent'),
                });
                return;
            }
            const title = { tr: titleTr.trim(), en: titleEn.trim() };
            const r = incident
                ? await updateIncidentAction(incident.id, {
                      title,
                      impact,
                      components: comps,
                      ...(fromLocal(startsAt)
                          ? { starts_at: fromLocal(startsAt) }
                          : {}),
                      ...(fromLocal(endsAt)
                          ? { ends_at: fromLocal(endsAt) }
                          : {}),
                      published,
                  })
                : await createIncidentAction({
                      kind,
                      status,
                      impact,
                      title,
                      components: comps,
                      starts_at: fromLocal(startsAt),
                      ends_at: fromLocal(endsAt),
                      message: { tr: msgTr.trim(), en: msgEn.trim() },
                      published,
                  });
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>
                        {incident
                            ? t('ops.incidents.dialog.editTitle')
                            : t('ops.incidents.dialog.createTitle')}
                    </DialogTitle>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                >
                    <div className="grid gap-4 sm:grid-cols-3">
                        <div className="grid gap-2">
                            <Label>{t('ops.incidents.fields.kind')}</Label>
                            <Select
                                value={kind}
                                disabled={!!incident}
                                onValueChange={(v) => changeKind(v as Kind)}
                            >
                                <SelectTrigger
                                    aria-label={t('ops.incidents.fields.kind')}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(['incident', 'maintenance'] as const).map(
                                        (k) => (
                                            <SelectItem key={k} value={k}>
                                                {t(`ops.incidents.kind.${k}`)}
                                            </SelectItem>
                                        ),
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                        {!incident && (
                            <div className="grid gap-2">
                                <Label>
                                    {t('ops.incidents.fields.status')}
                                </Label>
                                <Select
                                    value={status}
                                    onValueChange={(v) =>
                                        setStatus(v as Status)
                                    }
                                >
                                    <SelectTrigger
                                        aria-label={t(
                                            'ops.incidents.fields.status',
                                        )}
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {STATUSES[kind].map((s) => (
                                            <SelectItem key={s} value={s}>
                                                {t(`ops.incidents.status.${s}`)}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                        <div className="grid gap-2">
                            <Label>{t('ops.incidents.fields.impact')}</Label>
                            <Select
                                value={impact}
                                onValueChange={(v) => setImpact(v as Impact)}
                            >
                                <SelectTrigger
                                    aria-label={t(
                                        'ops.incidents.fields.impact',
                                    )}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {IMPACTS.map((s) => (
                                        <SelectItem key={s} value={s}>
                                            {t(`ops.incidents.impact.${s}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="inc-title-tr">
                                {t('ops.incidents.fields.titleTr')}
                            </Label>
                            <Input
                                id="inc-title-tr"
                                required
                                maxLength={200}
                                value={titleTr}
                                onChange={(e) => setTitleTr(e.target.value)}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="inc-title-en">
                                {t('ops.incidents.fields.titleEn')}
                            </Label>
                            <Input
                                id="inc-title-en"
                                required
                                maxLength={200}
                                value={titleEn}
                                onChange={(e) => setTitleEn(e.target.value)}
                            />
                        </div>
                    </div>
                    <fieldset className="grid gap-2">
                        <legend className="mb-2 text-sm font-medium">
                            {t('ops.incidents.fields.components')}
                        </legend>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {COMPONENTS.map((c) => (
                                <label
                                    key={c}
                                    className="flex items-center gap-2 text-sm"
                                >
                                    <Checkbox
                                        checked={comps.includes(c)}
                                        onCheckedChange={(v) =>
                                            toggle(c, v === true)
                                        }
                                        data-testid={`component-${c}`}
                                    />
                                    {t(`ops.components.${c}`)}
                                </label>
                            ))}
                        </div>
                    </fieldset>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="inc-starts">
                                {t('ops.incidents.fields.startsAt')}
                            </Label>
                            <DateTimePicker
                                id="inc-starts"
                                value={startsAt}
                                onValueChange={setStartsAt}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="inc-ends">
                                {t('ops.incidents.fields.endsAt')}
                            </Label>
                            <DateTimePicker
                                id="inc-ends"
                                value={endsAt}
                                onValueChange={setEndsAt}
                            />
                        </div>
                    </div>
                    {!incident && (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="inc-msg-tr">
                                    {t('ops.incidents.fields.messageTr')}
                                </Label>
                                <Textarea
                                    id="inc-msg-tr"
                                    required
                                    maxLength={2000}
                                    value={msgTr}
                                    onChange={(e) => setMsgTr(e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="inc-msg-en">
                                    {t('ops.incidents.fields.messageEn')}
                                </Label>
                                <Textarea
                                    id="inc-msg-en"
                                    required
                                    maxLength={2000}
                                    value={msgEn}
                                    onChange={(e) => setMsgEn(e.target.value)}
                                />
                            </div>
                        </div>
                    )}
                    <label className="flex items-center gap-3 text-sm">
                        <Switch
                            checked={published}
                            onCheckedChange={setPublished}
                            aria-label={t('ops.incidents.fields.publish')}
                        />
                        {t('ops.incidents.fields.publish')}
                    </label>
                    <DialogFooter>
                        <Button type="submit" disabled={pending}>
                            {t('ops.incidents.dialog.save')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function UpdateDialog({
    incident,
    onClose,
}: {
    incident: Incident;
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [status, setStatus] = useState<Status>(incident.status);
    const [msgTr, setMsgTr] = useState('');
    const [msgEn, setMsgEn] = useState('');
    const submit = () =>
        start(async () => {
            const r = await addIncidentUpdateAction(incident.id, {
                status,
                message: { tr: msgTr.trim(), en: msgEn.trim() },
            });
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>
                        {t('ops.incidents.dialog.updateTitle')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('ops.incidents.dialog.updateDescription')}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                >
                    <div className="grid gap-2">
                        <Label>{t('ops.incidents.fields.status')}</Label>
                        <Select
                            value={status}
                            onValueChange={(v) => setStatus(v as Status)}
                        >
                            <SelectTrigger
                                aria-label={t('ops.incidents.fields.status')}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {STATUSES[incident.kind].map((s) => (
                                    <SelectItem key={s} value={s}>
                                        {t(`ops.incidents.status.${s}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="upd-msg-tr">
                            {t('ops.incidents.fields.messageTr')}
                        </Label>
                        <Textarea
                            id="upd-msg-tr"
                            required
                            maxLength={2000}
                            value={msgTr}
                            onChange={(e) => setMsgTr(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="upd-msg-en">
                            {t('ops.incidents.fields.messageEn')}
                        </Label>
                        <Textarea
                            id="upd-msg-en"
                            required
                            maxLength={2000}
                            value={msgEn}
                            onChange={(e) => setMsgEn(e.target.value)}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="submit" disabled={pending}>
                            {t('ops.incidents.dialog.post')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
