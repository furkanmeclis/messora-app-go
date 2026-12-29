'use client';

import { assumedLimit, numberLimit } from '@/i18n/meta-terms';
import { intlLocale } from '@/i18n/config';
import { inSentence } from '@/i18n/text';
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    useTransition,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Info, Users, History } from 'lucide-react';
import { toast } from 'sonner';
import { newIdempotencyKey } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Field,
    FieldDescription,
    FieldGroup,
    FieldLabel,
    FieldLegend,
    FieldSet,
    FieldTitle,
} from '@/components/ui/field';
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { NumberField } from '@/components/ui/number-field';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useNumbers, useT, useLocale } from '@/i18n/client';
import { libraryPreviewSrc } from '@/lib/media-url';
import {
    emptyValues,
    initialValues,
    fieldOf,
    issuesOf,
    isMediaHeader,
    paramsFromValues,
    shapeOf,
    templateKey,
    templateTitle,
    valuesFromParams,
    type OfferFills,
    type ParamValues,
    type SampleContact,
} from '@/lib/templates';
import {
    TemplatePicker,
    type PickableTemplate,
} from '@/components/template-picker';
import {
    ParamIssues,
    TemplateParamsEditor,
} from '@/components/template-params';
import { UnsavedGuard, useUnsaved } from '@/components/unsaved-guard';
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { cn } from '@/lib/utils';
import { suggestedStart } from '@/lib/campaign-start';
import { changedFields } from '@/lib/changed-fields';
import { readCampaignDraft, writeCampaignDraft } from '@/lib/campaign-draft';
import { contactLabel } from '@/lib/contact-label';
import {
    defaultPlan,
    earliestTry,
    planInput,
    planIssues,
    planValues,
    type ResendPlanValues,
} from '@/lib/resend-plan';
import { formatInZone, utcToZoned, zonedToUtc } from '@/lib/timezone';
import type {
    ActionResult,
    Campaign,
    Offer,
    Schemas,
    Template,
} from '@/lib/types';
import {
    audienceEstimateAction,
    preflightAction,
    saveCampaignAction,
    loadCampaignButtons,
    startCampaignAction,
    type CampaignInput,
    type Preflight,
} from './actions';
import {
    audienceLabel,
    PRIORITIES,
    priorityLabel,
    type Priority,
} from './campaign-ui';
import { PreviousAudience } from './previous-audience';
import { CampaignTest } from './campaign-test';
import { IysGate } from './iys-gate';
import { PreflightPanel } from './preflight';
import { planIssueText, ResendPlanFields } from './resend-plan';
import { SuggestedStart } from './suggested-start';
import {
    ForecastPanel,
    quickRepliesOf,
    StartFacts,
    useForecast,
    forecastCategory,
} from './forecast';
import { ButtonQuestion, needsAnswer, useButtons } from './buttons';
import { loadTemplateButtons } from '../templates/actions';
import { CategoryConfirm } from './category';
import { categoryRefusal, type CategoryRefusal } from '@/lib/campaign-category';
import { ReactionMapEditor } from './[id]/analysis';
import type { PresetAudience } from '@/lib/campaign-audience';
import { LabelPicker, useLabelList } from './labels';
import type { WizardData } from './wizard-data';

/** "2026-12-26T03:15" is a time when people sleep (21:00 to 08:00). */
const isNight = (local: string) => {
    const h = Number(/T(\d{2})/.exec(local)?.[1] ?? 12);
    return h >= 21 || h < 8;
};

type Failure = Extract<ActionResult<unknown>, { ok: false }>;
type AudienceKind =
    'segment' | 'group' | 'tag' | 'all' | 'previous' | 'contacts';
type Reaction = 'positive' | 'negative' | 'neutral';

type State = {
    name: string;
    /** Campaign labels, by id. */
    labelIds: string[];
    /** '' = the default number. */
    phoneNumberId: string;
    template: string;
    params: ParamValues;
    audienceKind: AudienceKind;
    audienceId: string;
    windowSize: string;
    when: 'now' | 'schedule';
    scheduledAt: string;
    /** Linked offer ('' = none). */
    offerId: string;
    /** Unreached classes of a previous-campaign audience. */
    prevClasses: string[];
    priority: Priority;
    /** Rate cap in messages per second ('' = none). */
    maxMps: string;
    /** An explicit contact list (a follow-up to selected recipients). */
    contactIds: string[];
    /** Quick reply button → positive / negative / neutral. */
    reactionMap: Record<string, Reaction>;
    /** Departments mode: replies go to this department ('' = routing). */
    replyDepartment: string;
    replyWindowHours: number;
    /** Turkish numbers without recorded marketing consent are skipped. */
    consentedOnly: boolean;
    /** Marketing also to people whose consent is unknown. */
    includeUnknown: boolean;
    /** When the people Meta puts off are tried again. */
    resend: ResendPlanValues;
};

/** The audience the API expects for the chosen kind. */
function audienceOf(s: State): CampaignInput['audience'] {
    return {
        ...baseAudienceOf(s),
        ...(s.consentedOnly ? { consented_only: true } : {}),
        ...(s.includeUnknown ? { include_unknown_consent: true } : {}),
    };
}

function baseAudienceOf(s: State): CampaignInput['audience'] {
    if (s.audienceKind === 'all') return { all: true };
    if (s.audienceKind === 'contacts') return { contact_ids: s.contactIds };
    if (s.audienceKind === 'previous')
        return {
            previous_campaign: {
                campaign_id: s.audienceId,
                classes: s.prevClasses as NonNullable<
                    CampaignInput['audience']['previous_campaign']
                >['classes'],
            },
        };
    return { [`${s.audienceKind}_id`]: s.audienceId };
}

const STEPS = [
    'basics',
    'template',
    'variables',
    'audience',
    'review',
] as const;

/** At least a minute ahead (the API starts anything sooner right away). */
function isFuture(at: Date): boolean {
    return at.getTime() > Date.now() + 60_000;
}

/**
 * The offer's picture: its library file or its link. One uploaded to Meta
 * (image_media_id) has no address to show.
 */
function offerImage(o: Offer | undefined): string | undefined {
    if (!o) return undefined;
    return o.image_asset_id
        ? libraryPreviewSrc(o.image_asset_id)
        : (o.image_url ?? undefined);
}

const hasImage = (o?: Offer) =>
    !!(o && (o.image_asset_id || o.image_url || o.image_media_id));

/** What a newly chosen template starts with. The image of the linked offer
 * goes before the template's own file. */
function firstValues(tpl: Template | undefined, offer?: Offer): ParamValues {
    if (!tpl) return emptyValues();
    const shape = shapeOf(tpl);
    return initialValues(
        shape.header === 'image' && hasImage(offer)
            ? { ...shape, file: undefined }
            : shape,
    );
}

/** The values after another offer was linked: a file somebody chose stays,
 * the template's own one makes way for the offer's image and comes back. */
function valuesForOffer(
    v: ParamValues,
    tpl: Template | undefined,
    offer?: Offer,
): ParamValues {
    const own = tpl && shapeOf(tpl).file?.asset_id;
    if (v.media && (!own || v.media.asset_id !== own)) return v;
    const { media, mediaPreview } = firstValues(tpl, offer);
    return { ...v, media, mediaPreview };
}

function initialState(
    c: Campaign | undefined,
    timezone: string,
    templates: Template[],
    numbers: WizardData['numbers'],
    initialTemplate?: string,
    initialContacts: string[] = [],
    initialOffer?: Offer,
    initialAudience?: PresetAudience | null,
): State {
    if (!c) {
        // Preselected from the templates page, or the offer's own template
        // ("Start a campaign with this offer"): also pick a sender of the
        // template's account (templates are per account).
        const pre = initialOffer?.template_id
            ? templates.find((x) => x.id === initialOffer.template_id)
            : initialTemplate
              ? templates.find((x) => templateKey(x) === initialTemplate)
              : undefined;
        const def = numbers?.find((n) => n.is_default);
        const sender =
            pre && def?.account_id !== pre.account_id
                ? numbers?.find((n) => n.account_id === pre.account_id)
                : undefined;
        return {
            labelIds: [],
            name: initialOffer?.title ?? '',
            phoneNumberId: sender?.id ?? '',
            template: pre ? templateKey(pre) : '',
            params: firstValues(
                pre,
                initialOffer?.status !== 'expired' ? initialOffer : undefined,
            ),
            // "Add to a campaign" from the command palette: these contacts.
            audienceKind:
                initialContacts.length > 0
                    ? 'contacts'
                    : (initialAudience?.kind ?? 'segment'),
            audienceId:
                initialContacts.length > 0 ? '' : (initialAudience?.id ?? ''),
            windowSize: '',
            when: 'now',
            scheduledAt: '',
            offerId:
                initialOffer && initialOffer.status !== 'expired'
                    ? initialOffer.id
                    : '',
            prevClasses: ['temporary', 'ecosystem_limit', 'never_sent'],
            priority: 'normal',
            maxMps: '',
            contactIds: initialContacts,
            reactionMap: {},
            replyDepartment: '',
            replyWindowHours: 72,
            consentedOnly: false,
            includeUnknown: false,
            resend: defaultPlan,
        };
    }
    const a = c.audience;
    const kind: AudienceKind = a.all
        ? 'all'
        : a.contact_ids
          ? 'contacts'
          : a.previous_campaign
            ? 'previous'
            : a.group_id
              ? 'group'
              : a.tag_id
                ? 'tag'
                : 'segment';
    const tpl = templates.find(
        (x) => x.name === c.template_name && x.language === c.template_language,
    );
    return {
        name: c.name,
        labelIds: (c.labels ?? []).map((l) => l.id),
        phoneNumberId: c.phone_number_id,
        template: templateKey({
            name: c.template_name,
            language: c.template_language,
        }),
        // Everything stored is kept on edit, header media included.
        params: tpl
            ? valuesFromParams(c.template_params, shapeOf(tpl))
            : emptyValues(),
        audienceKind: kind,
        audienceId:
            a.segment_id ??
            a.group_id ??
            a.tag_id ??
            a.previous_campaign?.campaign_id ??
            '',
        windowSize: c.window_size ? String(c.window_size) : '',
        when: c.scheduled_at ? 'schedule' : 'now',
        scheduledAt: c.scheduled_at ? utcToZoned(c.scheduled_at, timezone) : '',
        offerId: c.offer_id ?? '',
        prevClasses: a.previous_campaign?.classes ?? [],
        priority: c.priority,
        maxMps: c.max_mps ? String(c.max_mps) : '',
        contactIds: a.contact_ids ?? [],
        reactionMap: (c.reaction_map ?? {}) as Record<string, Reaction>,
        replyDepartment: c.reply_department_id ?? '',
        replyWindowHours: c.reply_window_hours ?? 72,
        consentedOnly: a.consented_only === true,
        includeUnknown: a.include_unknown_consent === true,
        resend: planValues(c.resend_plan, timezone),
    };
}

/** The errors (the wizard's and the API's field names) a value corrects. */
const ERRORS_OF: Partial<Record<keyof State, string[]>> = {
    name: ['name'],
    phoneNumberId: ['phone_number_id'],
    template: ['template', 'template_name', 'template_language', 'params'],
    params: ['params', 'template_params', 'header', 'body', 'button'],
    offerId: ['offer_id', 'params'],
    audienceKind: ['audience'],
    audienceId: ['audience'],
    prevClasses: ['audience'],
    consentedOnly: ['audience'],
    includeUnknown: ['audience'],
    windowSize: ['window_size'],
    maxMps: ['max_mps'],
    priority: ['priority'],
    when: ['scheduled_at', 'resend_plan'],
    scheduledAt: ['scheduled_at', 'resend_plan'],
    resend: ['resend_plan'],
    replyDepartment: ['reply_department_id'],
    replyWindowHours: ['reply_window_hours'],
};

/** Which wizard step an API field error belongs to. */
function stepOf(field: string): number {
    if (field === 'name' || field === 'phone_number_id') return 0;
    if (field === 'offer_id' || field.startsWith('reply_')) return 1;
    if (field.startsWith('template_params')) return 2;
    if (field.startsWith('template')) return 1;
    if (field.startsWith('audience')) return 3;
    return 4;
}

export function CampaignWizard(props: Props) {
    return (
        <UnsavedGuard>
            <Wizard {...props} />
        </UnsavedGuard>
    );
}

type Props = {
    data: WizardData;
    campaign?: Campaign;
    initialTemplate?: string;
    initialContacts?: string[];
    /** An offer to promote (?offer=): its template, title and link. */
    initialOffer?: string;
    /** The group or segment to send to (?group=, ?segment=). */
    initialAudience?: PresetAudience | null;
    /**
     * A draft just made for selected recipients of another campaign: its
     * template is the one they were already sent, so it is not chosen.
     */
    followUp?: boolean;
    /** Opens at the last step, to choose when it starts. */
    startAtReview?: boolean;
};

function Wizard({
    data,
    campaign,
    initialTemplate,
    initialContacts,
    initialOffer,
    initialAudience,
    followUp = false,
    startAtReview = false,
}: Props) {
    const t = useT();
    const locale = useLocale();
    const { number: fmt } = useNumbers();
    const router = useRouter();
    const { guard } = useReauth();
    const labels = useLabelList(data.labels);
    const [suggested] = useState(() => suggestedStart(campaign));
    const [s, setS] = useState<State>(() => {
        const init = initialState(
            campaign,
            data.timezone,
            data.templates,
            data.numbers,
            initialTemplate,
            initialContacts,
            data.offers?.find((o) => o.id === initialOffer),
            initialAudience,
        );
        if (followUp)
            return {
                ...init,
                template: '',
                params: emptyValues(),
                reactionMap: {},
            };
        // The time its creator suggests, unless it is over.
        if (suggested && !suggested.passed && data.canStart)
            return {
                ...init,
                when: 'schedule' as const,
                scheduledAt: utcToZoned(suggested.at, data.timezone),
            };
        return startAtReview ? { ...init, when: 'schedule' as const } : init;
    });
    /** What is stored (or was opened): leaving with other values asks. */
    const [clean, setClean] = useState(() => JSON.stringify(s));
    /** A campaign begun in this tab and left before it was saved. */
    const [resumed, setResumed] = useState(false);
    const [step, setStep] = useState(startAtReview ? STEPS.length - 1 : 0);
    const [savedId, setSavedId] = useState<string | null>(campaign?.id ?? null);
    /** The state this page shows: a colleague's newer one is not started. */
    const [seen, setSeen] = useState(campaign?.updated_at);
    const scheduled = campaign?.status === 'scheduled';
    // A new campaign is kept in the tab, so only an existing one asks.
    const dirty = JSON.stringify(s) !== clean;
    const kept = !savedId && dirty;
    useUnsaved(!!savedId && dirty);
    const keptNow = useRef(false);
    useEffect(() => {
        keptNow.current = kept;
        if (!kept) return;
        const ask = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener('beforeunload', ask);
        return () => window.removeEventListener('beforeunload', ask);
    }, [kept]);
    useEffect(
        () => () => {
            if (keptNow.current) toast.info(t('campaigns.wizard.keptHere'));
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on leaving the page
        [],
    );
    const preset =
        !!campaign ||
        !!initialTemplate ||
        !!initialContacts?.length ||
        !!initialOffer ||
        !!initialAudience;
    useEffect(() => {
        if (preset) return;
        const found = readCampaignDraft<State & { step: number }>(
            data.memberId,
        );
        if (!found) return;
        const { step: at = 0, ...values } = found;
        /* eslint-disable react-hooks/set-state-in-effect -- the tab's storage is not there while rendering on the server */
        setS((v) => ({ ...v, ...values }));
        setStep(at);
        setResumed(true);
        /* eslint-enable react-hooks/set-state-in-effect */
    }, [preset, data.memberId]);
    useEffect(() => {
        if (savedId) return;
        if (dirty) writeCampaignDraft(data.memberId, { ...s, step });
    }, [s, step, dirty, savedId, data.memberId]);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [failure, setFailure] = useState<Failure | null>(null);
    const [categoryChange, setCategoryChange] =
        useState<CategoryRefusal | null>(null);
    const [idem, setIdem] = useState(newIdempotencyKey);
    const [pending, startTransition] = useTransition();
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [gateOpen, setGateOpen] = useState(false);
    const [estimates, setEstimates] = useState<Record<string, number | null>>(
        {},
    );
    const [preflights, setPreflights] = useState<
        Record<string, ActionResult<Preflight>>
    >({});
    const headingRef = useRef<HTMLHeadingElement>(null);

    /** Changes values; the errors of the corrected fields go. */
    const patch = (v: Partial<State>) => {
        setS((p) => ({ ...p, ...v }));
        const fixed = Object.keys(v).flatMap(
            (k) => ERRORS_OF[k as keyof State] ?? [],
        );
        setErrors((p) =>
            Object.fromEntries(
                Object.entries(p).filter(
                    ([k]) =>
                        !fixed.some((f) => k === f || k.startsWith(`${f}.`)),
                ),
            ),
        );
    };
    const set = <K extends keyof State>(k: K, v: State[K]) =>
        patch({ [k]: v } as Partial<State>);

    // ── Derived data ────────────────────────────────────────────────────
    const numbers = data.numbers;
    const defaultNumber = numbers?.find((n) => n.is_default);
    const sender = s.phoneNumberId
        ? numbers?.find((n) => n.id === s.phoneNumberId)
        : defaultNumber;
    const templates = useMemo(
        () =>
            sender
                ? data.templates.filter(
                      (t) => t.account_id === sender.account_id,
                  )
                : data.templates,
        [data.templates, sender],
    );
    const template: Template | undefined = templates.find(
        (t) => templateKey(t) === s.template,
    );
    const titleOf = useCallback(
        (x: PickableTemplate) =>
            templateTitle(x as Template, data.offers ?? null),
        [data.offers],
    );
    const shape = useMemo(
        () => (template ? shapeOf(template) : null),
        [template],
    );
    // A linked offer fills the countdown end, the coupon and an image.
    const offer = data.offers?.find((o) => o.id === s.offerId);
    const fills: OfferFills = offer
        ? {
              expiration: true,
              coupon: !!offer.coupon_code,
              media: hasImage(offer),
          }
        : {};
    const sample: SampleContact | undefined = data.sample
        ? { ...data.sample, name: data.sample.name || data.sample.profile_name }
        : undefined;

    const names: Record<string, string> = {};
    for (const x of data.segments ?? []) names[x.id] = x.name;
    for (const x of data.groups ?? []) names[x.id] = x.name;
    for (const x of data.tags ?? []) names[x.id] = x.name;
    for (const x of data.finished ?? []) names[x.id] = x.name;

    const audienceKey =
        s.audienceKind === 'all'
            ? 'all'
            : s.audienceKind === 'contacts'
              ? `contacts:${s.contactIds.length}`
              : s.audienceKind === 'previous'
                ? `previous:${s.audienceId}:${[...s.prevClasses].sort().join(',')}`
                : `${s.audienceKind}:${s.audienceId}`;
    const estimate: number | null | undefined = (() => {
        if (s.audienceKind === 'group')
            return data.groups?.find((g) => g.id === s.audienceId)
                ?.member_count;
        if (s.audienceKind === 'tag')
            return data.tags?.find((t) => t.id === s.audienceId)?.contact_count;
        if (s.audienceKind === 'contacts') return s.contactIds.length;
        return estimates[audienceKey];
    })();

    // Segment sizes and "all contacts" are counted by the API on demand.
    useEffect(() => {
        if (!data.canEstimate) return;
        if (s.audienceKind === 'segment' && !s.audienceId) return;
        if (s.audienceKind !== 'segment' && s.audienceKind !== 'all') return;
        if (audienceKey in estimates) return;
        let cancelled = false;
        audienceEstimateAction(
            s.audienceKind,
            s.audienceKind === 'segment' ? s.audienceId : undefined,
        ).then((r) => {
            if (!cancelled)
                setEstimates((e) => ({
                    ...e,
                    [audienceKey]: r.ok ? r.data : null,
                }));
        });
        return () => {
            cancelled = true;
        };
    }, [
        audienceKey,
        s.audienceKind,
        s.audienceId,
        estimates,
        data.canEstimate,
    ]);

    // The consent check runs on the review step for the chosen sender,
    // template and audience (cached per combination).
    const audienceChosen =
        s.audienceKind === 'all' ||
        (s.audienceKind === 'contacts' && s.contactIds.length > 0) ||
        (!!s.audienceId &&
            (s.audienceKind !== 'previous' || s.prevClasses.length > 0));
    const preflightKey =
        template && audienceChosen
            ? `${audienceKey}|${sender?.id ?? s.phoneNumberId}|${templateKey(template)}|${s.consentedOnly}|${s.includeUnknown}`
            : null;
    const preflight = preflightKey ? preflights[preflightKey] : undefined;
    useEffect(() => {
        // The previous-campaign audience shows its summary live on the
        // audience step.
        const live = step === 3 && s.audienceKind === 'previous';
        if ((step !== 4 && !live) || !preflightKey || !template) return;
        if (preflightKey in preflights) return;
        let cancelled = false;
        preflightAction({
            audience: audienceOf(s),
            ...((sender?.id ?? s.phoneNumberId)
                ? { phone_number_id: sender?.id ?? s.phoneNumberId }
                : {}),
            template_name: template.name,
            template_language: template.language,
        }).then((r) => {
            if (!cancelled) setPreflights((p) => ({ ...p, [preflightKey]: r }));
        });
        return () => {
            cancelled = true;
        };
    }, [step, preflightKey, preflights, template, sender, s]);

    const scheduleAt =
        s.when === 'schedule' ? zonedToUtc(s.scheduledAt, data.timezone) : null;
    // Meta puts only marketing messages off.
    const planned = template?.category?.toUpperCase() === 'MARKETING';

    // ── Validation ──────────────────────────────────────────────────────
    function validateStep(i: number): Record<string, string> {
        const e: Record<string, string> = {};
        if (i === 0) {
            if (!s.name.trim()) e.name = t('campaigns.wizard.errors.name');
            if (numbers && numbers.length === 0)
                e.phone_number_id = t('campaigns.wizard.errors.noNumber');
            else if (numbers && !sender)
                e.phone_number_id = t('campaigns.wizard.errors.chooseNumber');
        }
        if (i === 1) {
            if (!template)
                e.template = t('campaigns.wizard.errors.chooseTemplate');
            if (offer && offer.status === 'expired')
                e.offer_id = t('offers.campaign.ended');
        }
        if (i === 2 && shape && issuesOf(s.params, shape, fills).length > 0) {
            e.params = t('params.issues.title');
        }
        if (i === 3) {
            if (s.audienceKind === 'previous') {
                if (!s.audienceId)
                    e.audience = t('campaigns.engine.previous.chooseCampaign');
                else if (s.prevClasses.length === 0)
                    e.audience = t('campaigns.engine.previous.chooseClasses');
            } else if (s.audienceKind === 'contacts') {
                if (s.contactIds.length === 0)
                    e.audience = t('campaigns.wizard.errors.chooseSegment');
            } else if (s.audienceKind !== 'all' && !s.audienceId)
                e.audience = t(
                    s.audienceKind === 'segment'
                        ? 'campaigns.wizard.errors.chooseSegment'
                        : s.audienceKind === 'group'
                          ? 'campaigns.wizard.errors.chooseGroup'
                          : 'campaigns.wizard.errors.chooseTag',
                );
        }
        if (i === 4) {
            if (s.windowSize) {
                const n = Number(s.windowSize);
                if (!Number.isInteger(n) || n < 0 || n > 10000)
                    e.window_size = t('campaigns.wizard.errors.windowSize');
            }
            if (s.maxMps) {
                const n = Number(s.maxMps);
                if (!(n > 0 && n <= 1000))
                    e.max_mps = t('campaigns.engine.maxMpsHint');
            }
            if (s.when === 'schedule') {
                const at = zonedToUtc(s.scheduledAt, data.timezone);
                if (!at)
                    e.scheduled_at = t(
                        'campaigns.wizard.errors.chooseDateTime',
                    );
                else if (!isFuture(at))
                    e.scheduled_at = t('campaigns.wizard.errors.futureTime');
            }
            if (planned)
                for (const issue of planIssues(
                    s.resend,
                    data.timezone,
                    earliestTry(null, scheduleAt),
                ))
                    e[`resend_plan.${issue.field}`] = planIssueText(
                        t,
                        intlLocale(locale),
                        data.timezone,
                        issue,
                    );
        }
        return e;
    }

    /** The steps before i are complete, so i can be opened directly. */
    const canOpen = (i: number) =>
        STEPS.slice(0, i).every(
            (_, k) => Object.keys(validateStep(k)).length === 0,
        );

    const next = () => {
        const e = validateStep(step);
        setErrors(e);
        if (Object.keys(e).length === 0) goTo(step + 1);
    };

    const goTo = (i: number) => {
        setStep(i);
        requestAnimationFrame(() => headingRef.current?.focus());
    };

    // ── Saving ──────────────────────────────────────────────────────────
    function buildInput(): CampaignInput | null {
        if (!template || !shape) return null;
        const params = paramsFromValues(s.params, shape);
        const audience = audienceOf(s);
        return {
            name: s.name.trim(),
            // One deleted since the draft was kept is left out.
            label_ids: s.labelIds.filter((id) =>
                labels.all.some((l) => l.id === id),
            ),
            phone_number_id: sender?.id ?? (s.phoneNumberId || undefined),
            template_name: template.name,
            template_language: template.language,
            template_params: params,
            audience,
            window_size: s.windowSize ? Number(s.windowSize) : 0,
            priority: s.priority,
            // Another template has other buttons.
            reaction_map: Object.fromEntries(
                Object.entries(s.reactionMap).filter(([k]) =>
                    quickRepliesOf(template).includes(k),
                ),
            ),
            ...(s.maxMps
                ? { max_mps: Number(s.maxMps) }
                : savedId
                  ? ({ clear_max_mps: true } as Partial<CampaignInput>)
                  : {}),
            ...(s.offerId
                ? { offer_id: s.offerId }
                : savedId
                  ? ({ clear_offer: true } as Partial<CampaignInput>)
                  : {}),
            ...(s.replyDepartment
                ? {
                      reply_department_id: s.replyDepartment,
                      reply_window_hours: s.replyWindowHours,
                  }
                : savedId && data.departments.length > 0
                  ? ({ clear_reply_department: true } as Partial<CampaignInput>)
                  : {}),
            resend_plan: planInput(
                planned ? s.resend : defaultPlan,
                data.timezone,
            ),
        };
    }

    // What the draft held when it was opened or last saved.
    const [saved, setSaved] = useState(() => (savedId ? buildInput() : null));

    function showFailure(r: Failure) {
        const fe = r.fieldErrors ?? {};
        setErrors(fe);
        setFailure(r);
        const keys = Object.keys(fe);
        if (keys.length > 0) {
            goTo(Math.min(...keys.map(stepOf)));
        }
        if (r.code !== 'VALIDATION_ERROR') toast.error(r.message);
    }

    /** Saves and returns the campaign id, or null after showing errors. */
    async function save(
        toStart = false,
    ): Promise<{ id: string; seen?: string } | null> {
        for (let i = 0; i < STEPS.length; i++) {
            const e = validateStep(i);
            if (Object.keys(e).length > 0) {
                setErrors(e);
                goTo(i);
                return null;
            }
        }
        const input = buildInput();
        if (!input) return null;
        const changes = savedId
            ? changedFields(saved, input, [
                  'template_name',
                  'template_language',
                  'template_params',
              ])
            : input;
        // Only the start time changed: the start call carries it.
        if (savedId && Object.keys(changes).length === 0) {
            setClean(JSON.stringify(s));
            return { id: savedId, seen };
        }
        const r = await guard(() =>
            saveCampaignAction(
                savedId,
                {
                    ...changes,
                    ...(savedId && toStart && seen
                        ? { unchanged_since: seen }
                        : {}),
                } as CampaignInput,
                idem,
            ),
        );
        if (!r.ok) {
            if (!savedId) setIdem(newIdempotencyKey());
            showFailure(r);
            return null;
        }
        setClean(JSON.stringify(s));
        setSaved(input);
        setSeen(r.data.updated_at);
        if (!savedId) {
            setSavedId(r.data.id);
            writeCampaignDraft(data.memberId, null);
            // Later saves edit this draft instead of creating another one.
            window.history.replaceState(
                null,
                '',
                `/campaigns/${r.data.id}/edit`,
            );
        }
        return { id: r.data.id, seen: r.data.updated_at };
    }

    // Which automations the template's buttons start, and whether they do
    // for this campaign. A planned one keeps its copy and answer until the
    // question is answered again or another template is chosen.
    const [answer, setAnswer] = useState<{ template: string; run: boolean }>();
    const newAnswer =
        answer && answer.template === s.template ? answer.run : null;
    const review = step === STEPS.length - 1 && data.canStart && !!template;
    const liveButtons = useButtons(review ? template.id : null, () =>
        loadTemplateButtons(template?.id ?? ''),
    );
    const sameTemplate =
        template?.name === campaign?.template_name &&
        template?.language === campaign?.template_language;
    const keptButtons = useButtons(
        review && scheduled && sameTemplate && campaign
            ? `kept:${campaign.id}`
            : null,
        () => loadCampaignButtons(campaign?.id ?? ''),
    );
    const plannedRun =
        newAnswer === null && keptButtons?.ok && keptButtons.data.frozen
            ? keptButtons.data
            : null;
    const buttons = plannedRun ? keptButtons : liveButtons;
    const shownAnswer = plannedRun ? plannedRun.run : newAnswer;
    const question = review && (
        <ButtonQuestion
            loaded={buttons}
            value={shownAnswer}
            onChange={(run) => setAnswer({ template: s.template, run })}
        />
    );

    // What the review step priced, or else what the picker showed.
    const seenCategory = () => forecastCategory(forecast) ?? template?.category;

    const saveDraft = () =>
        startTransition(async () => {
            setFailure(null);
            const done = await save();
            // A planned campaign keeps the time shown on this page.
            const moved =
                done &&
                scheduled &&
                data.canStart &&
                s.when === 'schedule' &&
                campaign?.scheduled_at &&
                s.scheduledAt !==
                    utcToZoned(campaign.scheduled_at, data.timezone)
                    ? zonedToUtc(s.scheduledAt, data.timezone)
                    : null;
            // A new answer is kept with the plan too.
            const plan =
                moved ??
                (done &&
                scheduled &&
                data.canStart &&
                s.when === 'schedule' &&
                newAnswer !== null &&
                campaign?.scheduled_at
                    ? new Date(campaign.scheduled_at)
                    : null);
            if (done && plan) {
                const r = await guard(() =>
                    startCampaignAction(
                        done.id,
                        plan.toISOString(),
                        newIdempotencyKey(),
                        done.seen,
                        seenCategory(),
                        newAnswer,
                    ),
                );
                if (!r.ok) {
                    const change = categoryRefusal(r);
                    if (change) {
                        setCategoryChange(change);
                        return;
                    }
                    showFailure(r);
                    return;
                }
            }
            if (done) {
                toast.success(
                    scheduled && campaign?.scheduled_at
                        ? t('campaigns.wizard.savedScheduled', {
                              date: formatInZone(
                                  moved ?? new Date(campaign.scheduled_at),
                                  data.timezone,
                                  intlLocale(locale),
                              ),
                          })
                        : t('campaigns.wizard.draftSaved'),
                );
                router.push(`/campaigns/${done.id}`);
            }
        });

    const start = (confirmedCategory = seenCategory()) =>
        startTransition(async () => {
            setFailure(null);
            const done = await save(true);
            if (!done) {
                // The reason is on the page behind the dialog.
                setConfirmOpen(false);
                return;
            }
            const { id } = done;
            const at =
                s.when === 'schedule'
                    ? zonedToUtc(s.scheduledAt, data.timezone)
                    : null;
            const r = await guard(() =>
                startCampaignAction(
                    id,
                    at ? at.toISOString() : null,
                    newIdempotencyKey(),
                    done.seen,
                    confirmedCategory,
                    newAnswer,
                ),
            );
            setConfirmOpen(false);
            const change = categoryRefusal(r);
            setCategoryChange(change);
            if (change) return;
            if (!r.ok) {
                if (r.code === 'IYS_EXTENSION_REQUIRED') {
                    setGateOpen(true);
                    return;
                }
                showFailure(r);
                return;
            }
            toast.success(r.message ?? t('campaigns.actions.started'));
            router.push(`/campaigns/${id}`);
        });

    // ── Rendering helpers ───────────────────────────────────────────────
    /** A value as the review shows it: the field's name or the text. */
    const describe = (v: string | undefined) => {
        const f = fieldOf(v);
        if (!f) return v?.trim() || '—';
        return f.startsWith('attr:')
            ? t('params.attribute', { key: f.slice(5) })
            : t(`params.fields.${f as 'name'}`);
    };
    const err = (k: string) =>
        errors[k] ? (
            <p
                id={`cw-${k}-error`}
                role="alert"
                className="text-sm text-destructive"
            >
                {errors[k]}
            </p>
        ) : null;
    const aria = (k: string) => ({
        'aria-invalid': errors[k] ? true : undefined,
        'aria-describedby': errors[k] ? `cw-${k}-error` : undefined,
    });
    const otherErrors = Object.entries(errors).filter(
        ([k]) =>
            ![
                'name',
                'phone_number_id',
                'template',
                'template_name',
                'template_language',
                'audience',
                'window_size',
                'max_mps',
                'priority',
                'scheduled_at',
                'resend_plan.at',
                'resend_plan.until',
                'buttons',
                'params',
            ].includes(k) && !/^(header|body|button)\./.test(k),
    );

    /** The message as the recipient sees it (variables and review). */
    const messagePreview = template && (
        <WhatsAppPreview
            components={template.components}
            params={s.params}
            contact={sample}
            category={template.category}
            mediaSrc={
                s.params.mediaPreview ??
                s.params.media?.link ??
                // An earlier upload to Meta has no address: its name shows.
                (s.params.media?.id
                    ? undefined
                    : (offerImage(offer) ?? shape?.exampleMedia))
            }
            mediaName={s.params.media?.filename}
            expiresAt={offer ? new Date(offer.ends_at).getTime() : undefined}
            coupon={s.params.coupon || offer?.coupon_code || undefined}
        />
    );
    /** The message as it stands here, for a test (saved or not). */
    const testInput = () => {
        const input = buildInput();
        return (
            input && {
                phone_number_id: input.phone_number_id,
                template_name: input.template_name,
                template_language: input.template_language,
                template_params: input.template_params,
                audience: input.audience,
                ...(s.offerId ? { offer_id: s.offerId } : {}),
            }
        );
    };
    // Whom the deliberate choice adds, when the company allows it.
    const unknownCount =
        preflight?.ok && preflight.data.unknown_marketing === 'allow'
            ? (preflight.data.unknown_consent ?? 0)
            : 0;
    const forecast = useForecast(
        step === 4 && preflightKey && template
            ? {
                  audience: audienceOf(s),
                  ...((sender?.id ?? s.phoneNumberId)
                      ? { phone_number_id: sender?.id ?? s.phoneNumberId }
                      : {}),
                  template_name: template.name,
                  template_language: template.language,
                  priority: s.priority,
                  ...(s.maxMps ? { max_mps: Number(s.maxMps) } : {}),
                  ...(scheduleAt
                      ? { scheduled_at: scheduleAt.toISOString() }
                      : {}),
              }
            : null,
    );

    return (
        // As tall as the screen, so that "Next" keeps its place from step
        // to step (under a long step it sticks to the bottom).
        <div className="flex min-h-[calc(100svh-12rem)] flex-col gap-6">
            <nav aria-label={t('campaigns.wizard.campaignSteps')}>
                <ol className="flex flex-wrap gap-2">
                    {STEPS.map((key, i) => (
                        <li key={key}>
                            <Button
                                type="button"
                                size="sm"
                                variant={i === step ? 'default' : 'ghost'}
                                aria-current={i === step ? 'step' : undefined}
                                disabled={pending || (i > step && !canOpen(i))}
                                onClick={() => {
                                    setErrors({});
                                    goTo(i);
                                }}
                            >
                                <span
                                    aria-hidden
                                    className="flex size-5 items-center justify-center rounded-full border text-xs"
                                >
                                    {i < step ||
                                    (i > step &&
                                        i < STEPS.length - 1 &&
                                        canOpen(i + 1)) ? (
                                        <Check className="size-3" />
                                    ) : (
                                        i + 1
                                    )}
                                </span>
                                {t(`campaigns.wizard.steps.${key}`)}
                            </Button>
                        </li>
                    ))}
                </ol>
            </nav>

            {resumed && !savedId && (
                <Alert data-testid="wizard-resumed">
                    <History />
                    <AlertTitle>{t('campaigns.wizard.resumed')}</AlertTitle>
                    <AlertDescription>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="mt-1"
                            onClick={() => {
                                writeCampaignDraft(data.memberId, null);
                                setS(JSON.parse(clean) as State);
                                setResumed(false);
                                setErrors({});
                                goTo(0);
                            }}
                        >
                            {t('campaigns.wizard.startOver')}
                        </Button>
                    </AlertDescription>
                </Alert>
            )}

            {failure &&
                (failure.code !== 'VALIDATION_ERROR' ||
                    otherErrors.length > 0) && (
                    <Alert variant="destructive" data-testid="wizard-error">
                        <AlertCircle />
                        <AlertTitle>
                            {failure.code === 'NO_PHONE_NUMBER'
                                ? t('campaigns.wizard.noPhoneNumber')
                                : t('campaigns.wizard.notSaved')}
                        </AlertTitle>
                        <AlertDescription>
                            <p>{failure.message}</p>
                            {otherErrors.map(([k, v]) => (
                                <p key={k}>
                                    {k && <code>{k}</code>} {v}
                                </p>
                            ))}
                            {failure.code === 'NO_PHONE_NUMBER' && (
                                <Link
                                    href="/settings/phone-numbers"
                                    className="underline"
                                >
                                    {t('campaigns.wizard.openChannels')}
                                </Link>
                            )}
                            {failure.code === 'CAMPAIGN_CHANGED' && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="mt-2"
                                    onClick={() => window.location.reload()}
                                >
                                    {t('common.updated.reload')}
                                </Button>
                            )}
                        </AlertDescription>
                    </Alert>
                )}

            <Card>
                <CardHeader>
                    <CardTitle>
                        <h2
                            ref={headingRef}
                            tabIndex={-1}
                            className="outline-none"
                        >
                            {step + 1}.{' '}
                            {t(`campaigns.wizard.steps.${STEPS[step]!}`)}
                        </h2>
                    </CardTitle>
                    <CardDescription>
                        {t(`campaigns.wizard.stepHints.${STEPS[step]!}`)}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {step === 0 && (
                        <FieldGroup>
                            <Field data-invalid={!!errors.name}>
                                <FieldLabel htmlFor="cw-name">
                                    {t('campaigns.wizard.name')}
                                </FieldLabel>
                                <Input
                                    id="cw-name"
                                    {...aria('name')}
                                    value={s.name}
                                    maxLength={120}
                                    placeholder={t(
                                        'campaigns.wizard.namePlaceholder',
                                    )}
                                    onChange={(e) =>
                                        set('name', e.target.value)
                                    }
                                />
                                {err('name')}
                            </Field>
                            {numbers === null ? (
                                <p className="text-sm text-muted-foreground">
                                    {t('campaigns.wizard.defaultSends')}
                                </p>
                            ) : numbers.length === 0 ? (
                                <Alert
                                    variant="destructive"
                                    data-testid="no-phone-number"
                                >
                                    <AlertCircle />
                                    <AlertTitle>
                                        {t('campaigns.wizard.noPhoneNumber')}
                                    </AlertTitle>
                                    <AlertDescription>
                                        <p>
                                            {t('campaigns.wizard.connectFirst')}
                                        </p>
                                        <Link
                                            href="/settings/phone-numbers"
                                            className="underline"
                                        >
                                            {t('campaigns.wizard.openChannels')}
                                        </Link>
                                    </AlertDescription>
                                </Alert>
                            ) : (
                                <Field data-invalid={!!errors.phone_number_id}>
                                    <FieldLabel htmlFor="cw-sender">
                                        {t('campaigns.wizard.sender')}
                                    </FieldLabel>
                                    <Select
                                        value={sender?.id ?? ''}
                                        onValueChange={(v) => {
                                            set('phoneNumberId', v);
                                            set('template', '');
                                        }}
                                    >
                                        <SelectTrigger
                                            id="cw-sender"
                                            className="w-full"
                                            {...aria('phone_number_id')}
                                        >
                                            <SelectValue
                                                placeholder={t(
                                                    'campaigns.wizard.chooseNumber',
                                                )}
                                            />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {numbers.map((n) => (
                                                <SelectItem
                                                    key={n.id}
                                                    value={n.id}
                                                >
                                                    {n.display_phone_number}
                                                    {n.verified_name
                                                        ? ` · ${n.verified_name}`
                                                        : ''}
                                                    {n.is_default
                                                        ? t(
                                                              'campaigns.wizard.defaultSuffix',
                                                          )
                                                        : ''}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {err('phone_number_id') ?? (
                                        <FieldDescription>
                                            <SenderLimit number={sender} />
                                        </FieldDescription>
                                    )}
                                </Field>
                            )}
                            <Field>
                                <FieldTitle id="cw-labels">
                                    {t('compare.x.labels')}
                                </FieldTitle>
                                <div role="group" aria-labelledby="cw-labels">
                                    <LabelPicker
                                        labels={labels.all}
                                        value={s.labelIds}
                                        onChange={(ids) => set('labelIds', ids)}
                                        onCreated={labels.add}
                                        canCreate
                                    />
                                </div>
                                <FieldDescription>
                                    {t('compare.labels.wizardHint')}
                                </FieldDescription>
                            </Field>
                            {errors.phone_number_id &&
                                numbers?.length === 0 && (
                                    <p role="alert" className="sr-only">
                                        {errors.phone_number_id}
                                    </p>
                                )}
                        </FieldGroup>
                    )}

                    {step === 1 && (
                        <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
                            <Field data-invalid={!!errors.template}>
                                <FieldLabel htmlFor="cw-template">
                                    {t('campaigns.wizard.template')}
                                </FieldLabel>
                                {followUp && !template && (
                                    <FieldDescription data-testid="follow-up-template">
                                        {t('campaigns.wizard.followUpHint', {
                                            template:
                                                campaign?.template_name ?? '',
                                        })}
                                    </FieldDescription>
                                )}
                                {templates.length === 0 ? (
                                    <Alert data-testid="no-templates">
                                        <Info />
                                        <AlertDescription>
                                            {t('campaigns.wizard.noTemplates')}{' '}
                                            <Link
                                                href="/templates"
                                                className="underline"
                                            >
                                                {t(
                                                    'campaigns.wizard.manageTemplates',
                                                )}
                                            </Link>
                                        </AlertDescription>
                                    </Alert>
                                ) : (
                                    <TemplatePicker
                                        id="cw-template"
                                        templates={templates}
                                        value={template ? s.template : ''}
                                        onChange={(v) => {
                                            const next = templates.find(
                                                (x) => templateKey(x) === v,
                                            );
                                            patch({
                                                template: v,
                                                params: firstValues(
                                                    next,
                                                    offer,
                                                ),
                                            });
                                        }}
                                        placeholder={t(
                                            'campaigns.wizard.chooseTemplate',
                                        )}
                                        titleOf={titleOf}
                                    />
                                )}
                                {err('template') ??
                                    err('template_name') ??
                                    err('template_language')}
                            </Field>
                            {data.offers && data.offers.length > 0 && (
                                <Field data-invalid={!!errors.offer_id}>
                                    <FieldLabel htmlFor="cw-offer">
                                        {t('offers.campaign.label')}
                                    </FieldLabel>
                                    <Select
                                        value={s.offerId || 'none'}
                                        onValueChange={(v) =>
                                            patch({
                                                offerId: v === 'none' ? '' : v,
                                                params: valuesForOffer(
                                                    s.params,
                                                    template,
                                                    data.offers?.find(
                                                        (o) => o.id === v,
                                                    ),
                                                ),
                                            })
                                        }
                                    >
                                        <SelectTrigger
                                            id="cw-offer"
                                            className="w-full"
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none">
                                                {t('offers.campaign.none')}
                                            </SelectItem>
                                            {data.offers.map((o) => (
                                                <SelectItem
                                                    key={o.id}
                                                    value={o.id}
                                                    disabled={
                                                        o.status === 'expired'
                                                    }
                                                >
                                                    {o.title} ·{' '}
                                                    {t(
                                                        `offers.statuses.${o.status}`,
                                                    )}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FieldDescription>
                                        {t('offers.campaign.hint')}
                                    </FieldDescription>
                                    {err('offer_id')}
                                </Field>
                            )}
                            {data.departments.length > 0 && (
                                <Field
                                    data-invalid={!!errors.reply_department_id}
                                >
                                    <FieldLabel htmlFor="cw-reply-department">
                                        {t('approvals.replyDepartment')}
                                    </FieldLabel>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Select
                                            value={s.replyDepartment || 'none'}
                                            onValueChange={(v) =>
                                                set(
                                                    'replyDepartment',
                                                    v === 'none' ? '' : v,
                                                )
                                            }
                                        >
                                            <SelectTrigger
                                                id="cw-reply-department"
                                                className="w-64"
                                            >
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">
                                                    {t(
                                                        'approvals.replyDepartmentNone',
                                                    )}
                                                </SelectItem>
                                                {data.departments.map((d) => (
                                                    <SelectItem
                                                        key={d.id}
                                                        value={d.id}
                                                    >
                                                        {d.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        {s.replyDepartment && (
                                            <label className="flex items-center gap-2 text-sm">
                                                {t('approvals.replyWindow')}
                                                <NumberField
                                                    className="w-28"
                                                    min={1}
                                                    max={720}
                                                    value={s.replyWindowHours}
                                                    onValueChange={(n) =>
                                                        set(
                                                            'replyWindowHours',
                                                            n ?? 72,
                                                        )
                                                    }
                                                />
                                            </label>
                                        )}
                                    </div>
                                    {err('reply_department_id') ??
                                        err('reply_window_hours')}
                                </Field>
                            )}
                            {template && (
                                <div className="space-y-2">
                                    <h3 className="text-sm font-medium">
                                        {t('campaigns.wizard.preview')}
                                    </h3>
                                    <WhatsAppPreview
                                        components={template.components}
                                        coupon={offer?.coupon_code || undefined}
                                        mediaSrc={shape?.exampleMedia}
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {step === 2 &&
                        (!shape || !template ? (
                            <p className="text-sm text-muted-foreground">
                                {t('campaigns.wizard.chooseTemplateFirst')}
                            </p>
                        ) : (
                            <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
                                <div className="space-y-4">
                                    <TemplateParamsEditor
                                        shape={shape}
                                        value={s.params}
                                        onChange={(v) => set('params', v)}
                                        attributeKeys={data.attributeKeys}
                                        phoneNumberId={sender?.id}
                                        fills={fills}
                                    />
                                    {errors.params && (
                                        <ParamIssues
                                            shape={shape}
                                            value={s.params}
                                            fills={fills}
                                        />
                                    )}
                                </div>
                                <div className="space-y-2 lg:sticky lg:top-20 lg:self-start">
                                    <h3 className="text-sm font-medium">
                                        {sample
                                            ? t('params.preview.as', {
                                                  name:
                                                      sample.name ||
                                                      contactLabel(
                                                          t,
                                                          data.sample ?? {},
                                                      ),
                                              })
                                            : t('campaigns.wizard.preview')}
                                    </h3>
                                    {messagePreview}
                                </div>
                            </div>
                        ))}

                    {step === 3 && (
                        <FieldGroup>
                            <FieldSet>
                                <FieldLegend variant="label">
                                    {t('campaigns.wizard.sendTo')}
                                </FieldLegend>
                                <RadioCards
                                    aria-label={t(
                                        'campaigns.wizard.audienceType',
                                    )}
                                    className="grid-cols-2 sm:grid-cols-5"
                                    value={s.audienceKind}
                                    onValueChange={(v) =>
                                        patch({
                                            audienceKind: v as AudienceKind,
                                            audienceId: '',
                                        })
                                    }
                                >
                                    {(
                                        [
                                            ['segment', data.segments],
                                            ['group', data.groups],
                                            ['tag', data.tags],
                                            ['all', []],
                                            ['previous', data.finished],
                                            ...(s.contactIds.length > 0
                                                ? ([['contacts', []]] as const)
                                                : []),
                                        ] as const
                                    ).map(([kind, list]) => (
                                        <RadioCard
                                            key={kind}
                                            value={kind}
                                            disabled={list === null}
                                        >
                                            {t(
                                                `campaigns.wizard.kinds.${kind}`,
                                            )}
                                        </RadioCard>
                                    ))}
                                </RadioCards>
                            </FieldSet>
                            {s.audienceKind === 'previous' && (
                                <PreviousAudience
                                    campaigns={data.finished ?? []}
                                    campaignId={s.audienceId}
                                    classes={s.prevClasses}
                                    onCampaign={(v) => set('audienceId', v)}
                                    onClasses={(v) => set('prevClasses', v)}
                                    summary={
                                        preflightKey && template
                                            ? preflight
                                            : null
                                    }
                                    error={
                                        errors.audience ??
                                        errors['audience.previous_campaign']
                                    }
                                />
                            )}
                            {s.audienceKind === 'contacts' && (
                                <p className="text-sm text-muted-foreground">
                                    {t('campaigns.audience.contacts', {
                                        count: s.contactIds.length,
                                    })}
                                </p>
                            )}
                            {s.audienceKind !== 'all' &&
                                s.audienceKind !== 'previous' &&
                                s.audienceKind !== 'contacts' && (
                                    <AudiencePicker
                                        kind={s.audienceKind}
                                        value={s.audienceId}
                                        error={
                                            errors.audience ??
                                            errors[
                                                `audience.${s.audienceKind}_id`
                                            ]
                                        }
                                        options={
                                            (s.audienceKind === 'segment'
                                                ? data.segments
                                                : s.audienceKind === 'group'
                                                  ? data.groups?.map((g) => ({
                                                        id: g.id,
                                                        name: `${g.name} (${g.member_count})`,
                                                    }))
                                                  : data.tags?.map((t) => ({
                                                        id: t.id,
                                                        name: `${t.name} (${t.contact_count})`,
                                                    }))) ?? []
                                        }
                                        onChange={(v) => set('audienceId', v)}
                                    />
                                )}
                            {s.audienceKind === 'all' &&
                                errors.audience &&
                                err('audience')}
                            {s.audienceKind !== 'previous' &&
                                s.audienceKind !== 'contacts' && (
                                    <EstimateLine
                                        estimate={estimate}
                                        kind={s.audienceKind}
                                        chosen={
                                            s.audienceKind === 'all' ||
                                            !!s.audienceId
                                        }
                                    />
                                )}
                        </FieldGroup>
                    )}

                    {step === 4 && (
                        <div className="space-y-6">
                            {data.canStart ? (
                                <FieldSet>
                                    <FieldLegend variant="label">
                                        {t('campaigns.wizard.when')}
                                    </FieldLegend>
                                    {suggested && (
                                        <SuggestedStart
                                            suggested={suggested}
                                            timezone={data.timezone}
                                            chosen
                                        />
                                    )}
                                    <Segmented
                                        aria-label={t('campaigns.wizard.when')}
                                        className="self-start"
                                        value={s.when}
                                        onValueChange={(v) => set('when', v)}
                                        options={[
                                            {
                                                value: 'now',
                                                label: t(
                                                    'campaigns.wizard.startNow',
                                                ),
                                            },
                                            {
                                                value: 'schedule',
                                                label: t(
                                                    'campaigns.wizard.schedule',
                                                ),
                                            },
                                        ]}
                                    />
                                    {s.when === 'schedule' && (
                                        <Field
                                            className="max-w-xs"
                                            data-invalid={!!errors.scheduled_at}
                                        >
                                            <FieldLabel htmlFor="cw-at">
                                                {t(
                                                    'campaigns.wizard.dateTime',
                                                    {
                                                        zone: data.timezone,
                                                    },
                                                )}
                                            </FieldLabel>
                                            <DateTimePicker
                                                id="cw-at"
                                                min={utcToZoned(
                                                    new Date(),
                                                    data.timezone,
                                                )}
                                                value={s.scheduledAt}
                                                onValueChange={(v) =>
                                                    set('scheduledAt', v)
                                                }
                                            />
                                            {/* Keeps its place: the open picker must not
                                                move under the pointer. */}
                                            <p
                                                role="status"
                                                className={cn(
                                                    'text-warning-foreground text-sm',
                                                    !isNight(s.scheduledAt) &&
                                                        'invisible',
                                                )}
                                            >
                                                {t('campaigns.wizard.night')}
                                            </p>
                                            {err('scheduled_at') ?? (
                                                <FieldDescription>
                                                    {t(
                                                        'campaigns.wizard.profileZone',
                                                    )}
                                                    {(() => {
                                                        const at = zonedToUtc(
                                                            s.scheduledAt,
                                                            data.timezone,
                                                        );
                                                        return at
                                                            ? t(
                                                                  'campaigns.wizard.startsHere',
                                                                  {
                                                                      date: formatInZone(
                                                                          at,
                                                                          Intl.DateTimeFormat().resolvedOptions()
                                                                              .timeZone,
                                                                          intlLocale(
                                                                              locale,
                                                                          ),
                                                                      ),
                                                                  },
                                                              )
                                                            : '';
                                                    })()}
                                                </FieldDescription>
                                            )}
                                        </Field>
                                    )}
                                </FieldSet>
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    {t('campaigns.wizard.cannotStart')}
                                </p>
                            )}
                            {planned && (
                                <FieldSet>
                                    <FieldLegend variant="label">
                                        {t('campaigns.resends.plan.title')}
                                    </FieldLegend>
                                    <FieldDescription>
                                        {t('campaigns.resends.plan.intro')}
                                    </FieldDescription>
                                    <ResendPlanFields
                                        idPrefix="cw-resend"
                                        value={s.resend}
                                        onChange={(v) => set('resend', v)}
                                        timezone={data.timezone}
                                        earliest={earliestTry(null, scheduleAt)}
                                        errors={{
                                            at: errors['resend_plan.at'],
                                            until: errors['resend_plan.until'],
                                        }}
                                    />
                                </FieldSet>
                            )}
                            {/* Saving a plan has no dialog that asks. */}
                            {scheduled && s.when === 'schedule' && question}
                            <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
                                <dl className="grid content-start gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
                                    <dt className="text-muted-foreground">
                                        {t('campaigns.wizard.name')}
                                    </dt>
                                    <dd>{s.name}</dd>
                                    <dt className="text-muted-foreground">
                                        {t('campaigns.wizard.sender')}
                                    </dt>
                                    <dd>
                                        {sender
                                            ? `${sender.display_phone_number}${sender.verified_name ? ` · ${sender.verified_name}` : ''}`
                                            : t(
                                                  'campaigns.wizard.defaultNumber',
                                              )}
                                    </dd>
                                    <dt className="text-muted-foreground">
                                        {t('campaigns.wizard.template')}
                                    </dt>
                                    <dd>
                                        {template
                                            ? `${templateTitle(template, data.offers)} (${template.language})`
                                            : '—'}
                                    </dd>
                                    {offer && (
                                        <>
                                            <dt className="text-muted-foreground">
                                                {t('offers.campaign.label')}
                                            </dt>
                                            <dd>{offer.title}</dd>
                                        </>
                                    )}
                                    {shape &&
                                        [
                                            ...(isMediaHeader(shape.header)
                                                ? [
                                                      [
                                                          t(
                                                              'params.media.title',
                                                              {
                                                                  kind: inSentence(
                                                                      t(
                                                                          `params.media.${shape.header}`,
                                                                      ),
                                                                  ),
                                                              },
                                                          ),
                                                          s.params.media
                                                              ?.link ??
                                                              s.params.media
                                                                  ?.filename ??
                                                              (s.params.media
                                                                  ?.id ||
                                                              s.params.media
                                                                  ?.asset_id
                                                                  ? t(
                                                                        'params.media.uploaded',
                                                                    )
                                                                  : fills.media
                                                                    ? t(
                                                                          'campaigns.wizard.offerImage',
                                                                      )
                                                                    : '—'),
                                                      ],
                                                  ]
                                                : []),
                                            ...shape.headerVars.map((v) => [
                                                t('params.header', { name: v }),
                                                describe(s.params.header[v]),
                                            ]),
                                            ...shape.bodyVars.map((v) => [
                                                t('params.body', { name: v }),
                                                describe(s.params.body[v]),
                                            ]),
                                            ...shape.urlButtons.map((p) => [
                                                t('params.button', {
                                                    n: p + 1,
                                                }),
                                                describe(s.params.buttons[p]),
                                            ]),
                                        ].map(([k, v]) => (
                                            <div key={k} className="contents">
                                                <dt className="text-muted-foreground">
                                                    {k}
                                                </dt>
                                                <dd className="break-all">
                                                    {v}
                                                </dd>
                                            </div>
                                        ))}
                                    <dt className="text-muted-foreground">
                                        {t('campaigns.wizard.audience')}
                                    </dt>
                                    <dd>
                                        {audienceLabel(t, audienceOf(s), names)}
                                        {typeof estimate === 'number' &&
                                            t(
                                                'campaigns.wizard.aboutContacts',
                                                {
                                                    count: fmt(estimate),
                                                },
                                            )}
                                    </dd>
                                </dl>
                                <div className="space-y-2">
                                    <h3 className="text-sm font-medium">
                                        {t('campaigns.wizard.preview')}
                                    </h3>
                                    {messagePreview}
                                    {data.canStart && template && (
                                        <CampaignTest
                                            campaignId={savedId}
                                            input={testInput}
                                            sender={sender?.id}
                                        />
                                    )}
                                </div>
                            </div>

                            {preflightKey && (
                                <PreflightPanel
                                    result={preflight}
                                    canManageSettings={data.canConsentSettings}
                                    consentedOnly={s.consentedOnly}
                                    onConsentedOnly={(v) =>
                                        set('consentedOnly', v)
                                    }
                                    includeUnknown={s.includeUnknown}
                                    onIncludeUnknown={(v) =>
                                        set('includeUnknown', v)
                                    }
                                    onGate={() => setGateOpen(true)}
                                />
                            )}

                            {preflightKey && template && (
                                <ForecastPanel result={forecast} />
                            )}

                            {template && (
                                <ReactionMapEditor
                                    key={s.template}
                                    onlyButtons
                                    buttons={quickRepliesOf(template)}
                                    value={s.reactionMap}
                                    canEdit
                                    onChange={(m) => set('reactionMap', m)}
                                />
                            )}

                            <Field className="max-w-xs">
                                <FieldLabel htmlFor="cw-priority">
                                    {t('campaigns.engine.priority')}
                                </FieldLabel>
                                <Select
                                    value={s.priority}
                                    onValueChange={(v) =>
                                        set('priority', v as Priority)
                                    }
                                >
                                    <SelectTrigger
                                        id="cw-priority"
                                        className="w-full"
                                        data-testid="wizard-priority"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {PRIORITIES.map((p) => (
                                            <SelectItem key={p} value={p}>
                                                {priorityLabel(t, p)}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FieldDescription>
                                    {t('campaigns.engine.priorityHint')}
                                </FieldDescription>
                            </Field>

                            <details className="rounded-lg border p-3">
                                <summary className="cursor-pointer text-sm font-medium">
                                    {t('campaigns.wizard.advanced')}
                                </summary>
                                <Field
                                    className="mt-3 max-w-xs"
                                    data-invalid={!!errors.window_size}
                                >
                                    <FieldLabel htmlFor="cw-window">
                                        {t('campaigns.wizard.inFlight')}
                                    </FieldLabel>
                                    <NumberField
                                        id="cw-window"
                                        min={0}
                                        max={10000}
                                        step={1}
                                        allowEmpty
                                        placeholder={t(
                                            'campaigns.wizard.automatic',
                                        )}
                                        aria-invalid={
                                            errors.window_size
                                                ? true
                                                : undefined
                                        }
                                        value={
                                            s.windowSize === ''
                                                ? null
                                                : Number(s.windowSize)
                                        }
                                        onValueChange={(v) =>
                                            set(
                                                'windowSize',
                                                v === null ? '' : String(v),
                                            )
                                        }
                                    />
                                    {err('window_size') ?? (
                                        <FieldDescription>
                                            {t('campaigns.wizard.inFlightHint')}
                                        </FieldDescription>
                                    )}
                                </Field>
                                <Field
                                    className="mt-3 max-w-xs"
                                    data-invalid={!!errors.max_mps}
                                >
                                    <FieldLabel htmlFor="cw-maxmps">
                                        {t('campaigns.engine.maxMps')}
                                    </FieldLabel>
                                    <NumberField
                                        id="cw-maxmps"
                                        min={0}
                                        max={1000}
                                        step={0.01}
                                        allowEmpty
                                        placeholder={t(
                                            'campaigns.engine.noCap',
                                        )}
                                        value={
                                            s.maxMps === ''
                                                ? null
                                                : Number(s.maxMps)
                                        }
                                        onValueChange={(v) =>
                                            set(
                                                'maxMps',
                                                v === null || v === 0
                                                    ? ''
                                                    : String(v),
                                            )
                                        }
                                    />
                                    {err('max_mps') ?? (
                                        <FieldDescription>
                                            {t('campaigns.engine.maxMpsHint')}
                                        </FieldDescription>
                                    )}
                                </Field>
                            </details>
                        </div>
                    )}
                </CardContent>
            </Card>

            <div
                data-bottom-bar
                className="sticky bottom-0 z-10 mt-auto -mb-4 flex flex-wrap justify-between gap-2 bg-background/95 py-3 backdrop-blur"
            >
                <Button
                    type="button"
                    variant="outline"
                    disabled={step === 0 || pending}
                    onClick={() => goTo(step - 1)}
                >
                    {t('campaigns.wizard.back')}
                </Button>
                <div className="flex flex-wrap gap-2">
                    {step < STEPS.length - 1 ? (
                        <Button type="button" onClick={next} disabled={pending}>
                            {t('campaigns.wizard.next')}
                        </Button>
                    ) : (
                        <>
                            <Button
                                type="button"
                                variant={
                                    scheduled && s.when === 'schedule'
                                        ? 'default'
                                        : 'outline'
                                }
                                onClick={saveDraft}
                                disabled={pending}
                            >
                                {pending && <Spinner />}{' '}
                                {t(
                                    scheduled
                                        ? 'campaigns.wizard.saveChanges'
                                        : 'campaigns.wizard.saveDraft',
                                )}
                            </Button>
                            {/* Saving a planned campaign keeps its time too. */}
                            {data.canStart &&
                                !(scheduled && s.when === 'schedule') && (
                                    <Button
                                        type="button"
                                        disabled={pending}
                                        onClick={() => {
                                            const e = validateStep(4);
                                            setErrors(e);
                                            if (Object.keys(e).length > 0) {
                                                // It may be above the visible part.
                                                requestAnimationFrame(() =>
                                                    document
                                                        .querySelector(
                                                            '[id^="cw-"][role="alert"]',
                                                        )
                                                        ?.scrollIntoView({
                                                            block: 'center',
                                                        }),
                                                );
                                                return;
                                            }
                                            setConfirmOpen(true);
                                        }}
                                    >
                                        {pending && <Spinner />}
                                        {s.when === 'schedule'
                                            ? t(
                                                  'campaigns.wizard.scheduleCampaign',
                                              )
                                            : t(
                                                  'campaigns.wizard.startCampaign',
                                              )}
                                    </Button>
                                )}
                        </>
                    )}
                </div>
            </div>

            <IysGate
                open={gateOpen}
                onOpenChange={setGateOpen}
                campaignId={savedId}
                preflight={preflight?.ok ? preflight.data.iys : undefined}
                canInstall={data.canInstallExtensions}
                onConsentedOnly={() => {
                    set('consentedOnly', true);
                    toast.success(t('iys.gate.consentedOnlySet'));
                }}
            />

            <CategoryConfirm
                refusal={categoryChange}
                pending={pending}
                onConfirm={(category) => start(category)}
                onClose={() => setCategoryChange(null)}
            />

            <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {scheduleAt
                                ? t('campaigns.wizard.scheduleTitle')
                                : t('campaigns.dashboard.startTitle')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {scheduleAt
                                ? t('campaigns.wizard.scheduleBody', {
                                      date: formatInZone(
                                          scheduleAt,
                                          data.timezone,
                                          intlLocale(locale),
                                      ),
                                  })
                                : t('campaigns.dashboard.startDescription')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <StartFacts result={forecast} />
                    {question}
                    {s.includeUnknown && unknownCount > 0 && (
                        <Alert data-testid="start-unknown">
                            <AlertCircle />
                            <AlertDescription>
                                {t('consent.preflight.unknownChoice.confirm', {
                                    count: unknownCount,
                                    n: fmt(unknownCount),
                                })}
                            </AlertDescription>
                        </Alert>
                    )}
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={pending}>
                            {t('campaigns.wizard.cancel')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={
                                pending || needsAnswer(buttons, shownAnswer)
                            }
                            onClick={(e) => {
                                e.preventDefault();
                                start();
                            }}
                        >
                            {pending && <Spinner />}{' '}
                            {scheduleAt
                                ? t('campaigns.wizard.scheduleCampaign')
                                : t('campaigns.wizard.startNow')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

/** The chosen number's messaging limit, or what applies while it is unknown. */
function SenderLimit({
    number,
}: {
    number: Schemas['PhoneNumber'] | undefined;
}) {
    const t = useT();
    const limit = number ? numberLimit(t, number) : '';
    return limit
        ? t('campaigns.wizard.messagingLimit', { limit })
        : (assumedLimit(t, number?.campaign_limit) ??
              t('campaigns.wizard.templatesFromAccount'));
}

function EstimateLine({
    estimate,
    kind,
    chosen,
}: {
    estimate: number | null | undefined;
    kind: AudienceKind;
    chosen: boolean;
}) {
    const t = useT();
    const { number: fmt } = useNumbers();
    if (!chosen) return null;
    return (
        <p
            className="flex items-center gap-2 text-sm text-muted-foreground"
            role="status"
            data-testid="audience-estimate"
        >
            <Users className="size-4" />
            {estimate === undefined
                ? kind === 'segment' || kind === 'all'
                    ? t('campaigns.wizard.counting')
                    : t('campaigns.wizard.countUnavailable')
                : estimate === null
                  ? t('campaigns.wizard.countUnavailable')
                  : t(
                        kind === 'all'
                            ? 'campaigns.wizard.estimateAll'
                            : 'campaigns.wizard.estimate',
                        { count: fmt(estimate) },
                    )}
        </p>
    );
}

function AudiencePicker({
    kind,
    value,
    options,
    error,
    onChange,
}: {
    kind: Exclude<AudienceKind, 'all' | 'previous' | 'contacts'>;
    value: string;
    options: { id: string; name: string }[];
    error?: string;
    onChange: (v: string) => void;
}) {
    const t = useT();
    const label = t(`campaigns.wizard.pickers.${kind}`);
    return (
        <Field data-invalid={!!error}>
            <FieldLabel htmlFor="cw-audience">{label}</FieldLabel>
            {options.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t(`campaigns.wizard.none.${kind}`)}{' '}
                    <Link href="/contacts" className="underline">
                        {t('campaigns.wizard.manageContacts')}
                    </Link>
                </p>
            ) : (
                <Select value={value} onValueChange={onChange}>
                    <SelectTrigger
                        id="cw-audience"
                        className="w-full"
                        aria-invalid={error ? true : undefined}
                        aria-describedby={
                            error ? 'cw-audience-error' : undefined
                        }
                    >
                        <SelectValue
                            placeholder={t(`campaigns.wizard.choose.${kind}`)}
                        />
                    </SelectTrigger>
                    <SelectContent>
                        {options.map((o) => (
                            <SelectItem key={o.id} value={o.id}>
                                {o.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
            {error && (
                <p
                    id="cw-audience-error"
                    role="alert"
                    className="text-sm text-destructive"
                >
                    {error}
                </p>
            )}
        </Field>
    );
}
