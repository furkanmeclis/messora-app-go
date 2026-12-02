'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Eye, Gem, Handshake, X } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { usePlanName } from '@/components/plan-usage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { approvalBody, partnerPlans, type ApprovalDraft } from '@/lib/partners';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    approvePartnerApplicationAction,
    rejectPartnerApplicationAction,
} from '../../partner-actions';
import {
    ClearFilters,
    CsvButton,
    DetailSheet,
    EmptyState,
    Facts,
    SearchBox,
    StatusChips,
    useUrlParams,
    type AdminClientColumn,
} from '../admin-table';
import { CopyField } from '../copy-field';

type Application = Schemas['PartnerApplication'];
type Plan = Schemas['PlatformPlan'];

const TONE: Record<string, string> = {
    pending:
        'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    approved:
        'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    rejected: 'border-destructive/40 bg-destructive/10 text-destructive',
};

/** An application's status as a coloured badge. */
function StatusBadge({ status }: { status: string }) {
    const t = useT();
    return (
        <Badge
            variant="outline"
            className={cn('whitespace-nowrap', TONE[status])}
            data-testid="partner-application-status"
            data-status={status}
        >
            {t(`partners.statuses.${status}` as MessageKey)}
        </Badge>
    );
}

export function ProvidersAdmin({
    applications,
    counts,
    plans,
    selected,
}: {
    applications: Application[];
    counts: Schemas['PartnerApplicationCounts'];
    plans: Plan[];
    /** The application opened with ?id= (with its timeline). */
    selected: Application | null;
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const { set } = useUrlParams();
    const open = (a: Application) => set({ id: a.id });
    const columns: AdminClientColumn<Application>[] = [
        {
            id: 'company',
            header: t('partners.admin.columns.company'),
            hideable: false,
            sortValue: (a) => a.company,
            csv: (a) => a.company,
            cell: (a) => (
                <div className="min-w-0">
                    <button
                        type="button"
                        onClick={() => open(a)}
                        className="text-left font-medium hover:underline"
                    >
                        {a.company}
                    </button>
                    <div className="font-mono text-xs text-muted-foreground">
                        {a.reference}
                    </div>
                </div>
            ),
        },
        {
            id: 'contact',
            header: t('partners.admin.columns.contact'),
            sortValue: (a) => a.contact_name,
            csv: (a) => `${a.contact_name} <${a.email}>`,
            cell: (a) => (
                <div className="text-sm">
                    {a.contact_name}
                    <div className="text-xs text-muted-foreground">
                        {a.email}
                    </div>
                </div>
            ),
        },
        {
            id: 'volume',
            header: t('partners.admin.columns.volume'),
            csv: (a) => a.expected_monthly_messages,
            cell: (a) => (
                <span className="text-sm whitespace-nowrap">
                    {t(
                        `partners.volumes.${a.expected_monthly_messages}` as MessageKey,
                    )}
                </span>
            ),
        },
        {
            id: 'workspace',
            header: t('partners.admin.columns.workspace'),
            csv: (a) => a.workspace?.name,
            cell: (a) =>
                a.workspace ? (
                    <Link
                        href={`/tenants/${a.workspace.id}`}
                        className="text-sm hover:underline"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {a.workspace.name}
                    </Link>
                ) : (
                    <span className="text-muted-foreground">—</span>
                ),
        },
        {
            id: 'received',
            header: t('partners.admin.columns.received'),
            sortValue: (a) => a.created_at,
            csv: (a) => a.created_at,
            cell: (a) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmt(a.created_at)}
                </span>
            ),
        },
        {
            id: 'status',
            header: t('partners.admin.columns.status'),
            csv: (a) => a.status,
            cell: (a) => <StatusBadge status={a.status} />,
        },
    ];
    return (
        <div className="grid gap-4" data-testid="partner-applications">
            <ClientDataTable
                rows={applications}
                columns={columns}
                rowId={(a) => a.id}
                storageKey="admin:partner-applications"
                initialSort="-received"
                rowTestId="partner-application-row"
                onRowClick={open}
                highlightId={selected?.id}
                rowMenu={(a) => [
                    [
                        {
                            id: 'open',
                            label: t('partners.admin.detail.open'),
                            icon: Eye,
                            run: () => open(a),
                        },
                    ],
                ]}
                toolbar={
                    <>
                        <SearchBox placeholder={t('partners.admin.search')} />
                        <StatusChips
                            allLabel={t('partners.admin.all')}
                            allValue="all"
                            fallback="pending"
                            chips={[
                                {
                                    value: 'pending',
                                    label: t('partners.statuses.pending'),
                                    tone: 'warn',
                                    count: counts.pending,
                                },
                                {
                                    value: 'approved',
                                    label: t('partners.statuses.approved'),
                                    tone: 'good',
                                    count: counts.approved,
                                },
                                {
                                    value: 'rejected',
                                    label: t('partners.statuses.rejected'),
                                    tone: 'muted',
                                    count: counts.rejected,
                                },
                            ]}
                        />
                        <ClearFilters keys={['q']} />
                        <CsvButton
                            rows={applications}
                            columns={columns}
                            name="provider-applications"
                        />
                    </>
                }
                empty={
                    <EmptyState
                        icon={<Handshake />}
                        title={t('partners.admin.empty')}
                        hint={t('partners.admin.emptyHint')}
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
            <Detail
                application={selected}
                plans={plans}
                onClose={() => set({ id: null })}
            />
        </div>
    );
}

function Detail({
    application: a,
    plans,
    onClose,
}: {
    application: Application | null;
    plans: Plan[];
    onClose: () => void;
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const planName = usePlanName();
    const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
    const planLabel = (key: string | null | undefined) => {
        if (!key) return null;
        const p = plans.find((x) => x.key === key);
        return p ? planName(p) : key;
    };
    const attribution = Object.entries(a?.attribution ?? {});
    return (
        <>
            <DetailSheet
                open={a !== null}
                onOpenChange={(o) => !o && onClose()}
                title={a?.company}
                description={
                    a && (
                        <span className="flex flex-wrap items-center gap-2">
                            <span className="font-mono">{a.reference}</span>
                            <StatusBadge status={a.status} />
                        </span>
                    )
                }
                footer={
                    a?.status === 'pending' && (
                        <>
                            <Button
                                variant="outline"
                                onClick={() => setDialog('reject')}
                                data-testid="partner-application-reject"
                            >
                                <X /> {t('partners.admin.reject.button')}
                            </Button>
                            <Button
                                onClick={() => setDialog('approve')}
                                data-testid="partner-application-approve"
                            >
                                <Check /> {t('partners.admin.approve.button')}
                            </Button>
                        </>
                    )
                }
            >
                {a && (
                    <div
                        className="grid gap-5"
                        data-testid="partner-application"
                    >
                        <Facts
                            items={[
                                {
                                    label: t('partners.admin.detail.contact'),
                                    value: a.contact_name,
                                },
                                {
                                    label: t('partners.admin.detail.email'),
                                    value: (
                                        <a
                                            href={`mailto:${a.email}`}
                                            title={a.email}
                                            className="block truncate hover:underline"
                                        >
                                            {a.email}
                                        </a>
                                    ),
                                },
                                {
                                    label: t('partners.admin.detail.phone'),
                                    value: a.phone,
                                },
                                {
                                    label: t('partners.admin.detail.website'),
                                    value: a.website ? (
                                        <a
                                            href={a.website}
                                            title={a.website}
                                            target="_blank"
                                            rel="noreferrer noopener"
                                            className="block truncate hover:underline"
                                        >
                                            {a.website.replace(
                                                /^https?:\/\//,
                                                '',
                                            )}
                                        </a>
                                    ) : null,
                                },
                                {
                                    label: t('partners.admin.detail.volume'),
                                    value: t(
                                        `partners.volumes.${a.expected_monthly_messages}` as MessageKey,
                                    ),
                                },
                                {
                                    label: t('partners.admin.detail.locale'),
                                    value: t(
                                        `partners.admin.locales.${a.locale}` as MessageKey,
                                    ),
                                },
                                {
                                    label: t('partners.admin.detail.received'),
                                    value: fmt(a.created_at),
                                },
                                {
                                    label: t(
                                        'partners.admin.detail.sourcePage',
                                    ),
                                    value: a.source_page || null,
                                    mono: true,
                                },
                                {
                                    label: t('partners.admin.detail.ip'),
                                    value: a.submitted_ip,
                                    mono: true,
                                },
                            ]}
                        />
                        <div className="grid gap-1">
                            <p className="text-xs font-medium text-muted-foreground">
                                {t('partners.admin.detail.useCase')}
                            </p>
                            <p className="text-sm whitespace-pre-line">
                                {a.use_case}
                            </p>
                        </div>
                        {a.consents.length > 0 && (
                            <div className="grid gap-1">
                                <p className="text-xs font-medium text-muted-foreground">
                                    {t('partners.admin.detail.consents')}
                                </p>
                                <ul className="grid list-disc gap-1 pl-5 text-sm">
                                    {a.consents.map((c) => (
                                        <li key={c.key}>{c.text}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {attribution.length > 0 && (
                            <div className="grid gap-2">
                                <p className="text-xs font-medium text-muted-foreground">
                                    {t('partners.admin.detail.attribution')}
                                </p>
                                <Facts
                                    items={attribution.map(([k, v]) => ({
                                        label: k,
                                        value: v,
                                        mono: true,
                                    }))}
                                />
                            </div>
                        )}
                        {a.status !== 'pending' && (
                            <div className="grid gap-2">
                                <p className="text-xs font-medium text-muted-foreground">
                                    {t('partners.admin.detail.decision')}
                                </p>
                                <Facts
                                    items={[
                                        ...(a.workspace
                                            ? [
                                                  {
                                                      label: t(
                                                          'partners.admin.detail.workspace',
                                                      ),
                                                      value: (
                                                          <Link
                                                              href={`/tenants/${a.workspace.id}`}
                                                              className="font-medium text-primary hover:underline"
                                                              data-testid="partner-application-workspace"
                                                          >
                                                              {a.workspace.name}
                                                          </Link>
                                                      ),
                                                  },
                                              ]
                                            : []),
                                        ...(a.workspace_mode
                                            ? [
                                                  {
                                                      label: t(
                                                          'partners.admin.detail.workspaceMode',
                                                      ),
                                                      value: t(
                                                          `partners.admin.modes.${a.workspace_mode}` as MessageKey,
                                                      ),
                                                  },
                                              ]
                                            : []),
                                        ...(a.plan_key
                                            ? [
                                                  {
                                                      label: t(
                                                          'partners.admin.detail.plan',
                                                      ),
                                                      value: planLabel(
                                                          a.plan_key,
                                                      ),
                                                  },
                                              ]
                                            : []),
                                        {
                                            label: t(
                                                'partners.admin.detail.decidedBy',
                                            ),
                                            value: a.decided_by ?? null,
                                        },
                                        {
                                            label: t(
                                                'partners.admin.detail.decidedAt',
                                            ),
                                            value: a.decided_at
                                                ? fmt(a.decided_at)
                                                : null,
                                        },
                                        ...(a.decision_reason
                                            ? [
                                                  {
                                                      label: t(
                                                          'partners.admin.detail.reason',
                                                      ),
                                                      value: a.decision_reason,
                                                  },
                                              ]
                                            : []),
                                    ]}
                                />
                            </div>
                        )}
                        {(a.events?.length ?? 0) > 0 && (
                            <div className="grid gap-2">
                                <p className="text-xs font-medium text-muted-foreground">
                                    {t('partners.admin.detail.timeline')}
                                </p>
                                <Timeline events={a.events ?? []} />
                            </div>
                        )}
                    </div>
                )}
            </DetailSheet>
            {a && dialog === 'approve' && (
                <ApproveDialog
                    application={a}
                    plans={plans}
                    onClose={() => setDialog(null)}
                />
            )}
            {a && dialog === 'reject' && (
                <RejectDialog application={a} onClose={() => setDialog(null)} />
            )}
        </>
    );
}

/** An application's steps, oldest first. */
function Timeline({
    events,
}: {
    events: Schemas['PartnerApplicationEvent'][];
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    return (
        <ol
            className="grid gap-2 border-l pl-4"
            aria-label={t('partners.admin.detail.timeline')}
            data-testid="partner-application-timeline"
        >
            {events.map((e, i) => (
                <li
                    key={`${e.created_at}-${i}`}
                    className="relative text-sm"
                    data-event={e.event}
                >
                    <span
                        aria-hidden
                        className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-primary/60"
                    />
                    <span className="font-medium">
                        {t(`partners.events.${e.event}` as MessageKey)}
                    </span>
                    <span className="text-muted-foreground">
                        {' · '}
                        {e.actor_name ||
                            t(`partners.actors.${e.actor_kind}` as MessageKey)}
                        {' · '}
                        {fmt(e.created_at)}
                    </span>
                    {e.note && (
                        <p className="mt-0.5 whitespace-pre-line text-muted-foreground">
                            {/* A sent e-mail's note is its stage (received,
                                approved, rejected): show the stage's name. */}
                            {e.event === 'email_sent'
                                ? t(
                                      `partners.mailStages.${e.note}` as MessageKey,
                                  )
                                : e.note}
                        </p>
                    )}
                </li>
            ))}
        </ol>
    );
}

function ApproveDialog({
    application: a,
    plans,
    onClose,
}: {
    application: Application;
    plans: Plan[];
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const planName = usePlanName();
    const eligible = partnerPlans(plans);
    const owned = a.owned_workspaces ?? [];
    const [draft, setDraft] = useState<ApprovalDraft>({
        planKey: eligible.length === 1 ? (eligible[0]?.key ?? '') : '',
        mode: 'new',
        name: '',
        tenantId: '',
        note: '',
    });
    const [invitation, setInvitation] = useState<string | null>(null);
    const [pending, start] = useTransition();
    const body = approvalBody(draft);
    const close = () => onClose();
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!body) return;
        start(async () => {
            const r = await approvePartnerApplicationAction(a.id, body);
            if (!notify(r)) return;
            if (r.data.owner_invitation) {
                setInvitation(r.data.owner_invitation.accept_url);
                router.refresh();
                return;
            }
            onClose();
            router.refresh();
        });
    };
    return (
        <Dialog open onOpenChange={(o) => !o && close()}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {t(
                            invitation
                                ? 'partners.admin.approve.done'
                                : 'partners.admin.approve.title',
                        )}
                    </DialogTitle>
                    <DialogDescription>
                        {t(
                            invitation
                                ? 'partners.admin.approve.doneDescription'
                                : 'partners.admin.approve.description',
                        )}
                    </DialogDescription>
                </DialogHeader>
                {invitation ? (
                    <div className="grid gap-4">
                        <div className="space-y-2">
                            <Label>
                                {t('partners.admin.approve.invitation')}
                            </Label>
                            <CopyField
                                value={invitation}
                                testId="partner-owner-accept-url"
                            />
                            <p className="text-xs text-muted-foreground">
                                {t('partners.admin.approve.invitationHint')}
                            </p>
                        </div>
                        <DialogFooter>
                            <Button onClick={close}>
                                {t('partners.admin.approve.close')}
                            </Button>
                        </DialogFooter>
                    </div>
                ) : eligible.length === 0 ? (
                    <EmptyState
                        icon={<Gem />}
                        title={t('partners.admin.approve.noPlan')}
                        hint={t('partners.admin.approve.noPlanHint')}
                        action={
                            <Button variant="outline" size="sm" asChild>
                                <Link href="/plans">
                                    {t('partners.admin.approve.openPlans')}
                                </Link>
                            </Button>
                        }
                    />
                ) : (
                    <form onSubmit={submit} className="grid gap-4">
                        <Field>
                            <FieldLabel htmlFor="pa-plan">
                                {t('partners.admin.approve.plan')}
                            </FieldLabel>
                            <Select
                                value={draft.planKey}
                                onValueChange={(v) =>
                                    setDraft({ ...draft, planKey: v })
                                }
                            >
                                <SelectTrigger
                                    id="pa-plan"
                                    className="w-full"
                                    data-testid="partner-approve-plan"
                                >
                                    <SelectValue
                                        placeholder={t(
                                            'partners.admin.approve.planPlaceholder',
                                        )}
                                    />
                                </SelectTrigger>
                                <SelectContent>
                                    {eligible.map((p) => (
                                        <SelectItem key={p.key} value={p.key}>
                                            {planName(p)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <FieldDescription>
                                {t('partners.admin.approve.planHint')}
                            </FieldDescription>
                        </Field>
                        <Field>
                            <FieldLabel>
                                {t('partners.admin.approve.workspace')}
                            </FieldLabel>
                            <Segmented
                                fill
                                aria-label={t(
                                    'partners.admin.approve.workspace',
                                )}
                                value={draft.mode}
                                disabled={owned.length === 0}
                                onValueChange={(mode) =>
                                    setDraft({ ...draft, mode })
                                }
                                options={(['new', 'existing'] as const).map(
                                    (m) => ({
                                        value: m,
                                        label: t(
                                            `partners.admin.modes.${m}` as MessageKey,
                                        ),
                                    }),
                                )}
                            />
                            {owned.length === 0 && (
                                <FieldDescription>
                                    {t('partners.admin.approve.noExisting')}
                                </FieldDescription>
                            )}
                        </Field>
                        {draft.mode === 'new' ? (
                            <Field>
                                <FieldLabel htmlFor="pa-name">
                                    {t('partners.admin.approve.name')}
                                </FieldLabel>
                                <Input
                                    id="pa-name"
                                    maxLength={160}
                                    placeholder={a.company}
                                    value={draft.name}
                                    onChange={(e) =>
                                        setDraft({
                                            ...draft,
                                            name: e.target.value,
                                        })
                                    }
                                />
                                <FieldDescription>
                                    {t('partners.admin.approve.nameHint')}
                                </FieldDescription>
                            </Field>
                        ) : (
                            <Field>
                                <FieldLabel htmlFor="pa-existing">
                                    {t('partners.admin.approve.existing')}
                                </FieldLabel>
                                <Select
                                    value={draft.tenantId}
                                    onValueChange={(v) =>
                                        setDraft({ ...draft, tenantId: v })
                                    }
                                >
                                    <SelectTrigger
                                        id="pa-existing"
                                        className="w-full"
                                    >
                                        <SelectValue
                                            placeholder={t(
                                                'partners.admin.approve.existingPlaceholder',
                                            )}
                                        />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {owned.map((w) => (
                                            <SelectItem key={w.id} value={w.id}>
                                                {w.name}{' '}
                                                <span className="font-mono text-xs text-muted-foreground">
                                                    {w.slug}
                                                </span>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FieldDescription>
                                    {t('partners.admin.approve.existingHint')}
                                </FieldDescription>
                            </Field>
                        )}
                        <Field>
                            <FieldLabel htmlFor="pa-note">
                                {t('partners.admin.approve.note')}
                            </FieldLabel>
                            <Textarea
                                id="pa-note"
                                rows={3}
                                maxLength={2000}
                                value={draft.note}
                                onChange={(e) =>
                                    setDraft({ ...draft, note: e.target.value })
                                }
                            />
                            <FieldDescription>
                                {t('partners.admin.approve.noteHint')}
                            </FieldDescription>
                        </Field>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={onClose}
                            >
                                {t('common.cancel')}
                            </Button>
                            <Button
                                type="submit"
                                disabled={!body || pending}
                                data-testid="partner-approve-confirm"
                            >
                                {pending && <Spinner />}
                                {t('partners.admin.approve.button')}
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}

function RejectDialog({
    application: { id, locale },
    onClose,
}: {
    application: Application;
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [reason, setReason] = useState('');
    const [pending, start] = useTransition();
    const valid = reason.trim().length >= 3;
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        start(async () => {
            if (notify(await rejectPartnerApplicationAction(id, reason))) {
                onClose();
                router.refresh();
            }
        });
    };
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>
                            {t('partners.admin.reject.title')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('partners.admin.reject.description', {
                                language: t(
                                    `partners.admin.locales.${locale}` as MessageKey,
                                ),
                            })}
                        </DialogDescription>
                    </DialogHeader>
                    <Field>
                        <FieldLabel htmlFor="pa-reason">
                            {t('partners.admin.reject.reason')}
                        </FieldLabel>
                        <Textarea
                            id="pa-reason"
                            rows={3}
                            minLength={3}
                            maxLength={2000}
                            required
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </Field>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            variant="destructive"
                            disabled={!valid || pending}
                            data-testid="partner-reject-confirm"
                        >
                            {pending && <Spinner />}
                            {t('partners.admin.reject.button')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
