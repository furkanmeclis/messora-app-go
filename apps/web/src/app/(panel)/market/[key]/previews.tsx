'use client';

import { useMemo, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { Eye } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { useT } from '@/i18n/client';
import type { MessageKey, Translate } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { FlowCanvas } from '../../automations/canvas';
import { graphFromSteps } from '../../automations/graph';
import { describeTrigger, triggerLabel } from '../../automations/model';
import {
    CanvasContext,
    type CanvasContextValue,
} from '../../automations/nodes';
import { TagChip } from '../../contacts/tag-chip';
import { fieldKind } from '../../contacts/segments/segment-tree';

type Previews = Schemas['ExtensionPreviews'];
type AutomationPreview = Schemas['ExtensionAutomationPreview'];
type TemplatePreview = Schemas['ExtensionTemplatePreview'];
type SegmentPreview = Schemas['ExtensionSegmentPreview'];

const SECTIONS = ['automations', 'templates', 'tags', 'segments'] as const;

/**
 * What a content pack creates, shown in full before installing: only the
 * sections its manifest opts into (extension.yaml previews). Everything is
 * read from the extension's detail; nothing is installed or sent.
 */
export function ExtensionPreviews({ previews }: { previews: Previews }) {
    const t = useT();
    const sections = SECTIONS.filter((s) => (previews[s]?.length ?? 0) > 0);
    if (sections.length === 0) return null;
    return (
        <Card data-testid="extension-previews">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Eye className="size-4 text-primary" />
                    {t('market.preview.title')}
                </CardTitle>
                <CardDescription>{t('market.preview.hint')}</CardDescription>
            </CardHeader>
            <CardContent>
                <Tabs defaultValue={sections[0]}>
                    <TabsList className="flex-wrap">
                        {sections.map((s) => (
                            <TabsTrigger key={s} value={s}>
                                {t(`market.preview.tabs.${s}` as MessageKey)} (
                                {previews[s]!.length})
                            </TabsTrigger>
                        ))}
                    </TabsList>
                    {previews.automations && (
                        <TabsContent value="automations" className="pt-3">
                            <Automations list={previews.automations} />
                        </TabsContent>
                    )}
                    {previews.templates && (
                        <TabsContent value="templates" className="pt-3">
                            <Templates list={previews.templates} />
                        </TabsContent>
                    )}
                    {previews.tags && (
                        <TabsContent value="tags" className="pt-3">
                            <ul
                                className="flex flex-wrap gap-1.5"
                                data-testid="preview-tags"
                            >
                                {previews.tags.map((tag) => (
                                    <li key={tag.key}>
                                        <TagChip
                                            name={tag.name}
                                            color={tag.color}
                                        />
                                    </li>
                                ))}
                            </ul>
                        </TabsContent>
                    )}
                    {previews.segments && (
                        <TabsContent value="segments" className="pt-3">
                            <ul
                                className="space-y-4"
                                data-testid="preview-segments"
                            >
                                {previews.segments.map((s) => (
                                    <Segment key={s.key} segment={s} />
                                ))}
                            </ul>
                        </TabsContent>
                    )}
                </Tabs>
            </CardContent>
        </Card>
    );
}

function Automations({ list }: { list: AutomationPreview[] }) {
    const t = useT();
    const [key, setKey] = useState(list[0]!.key);
    const current = list.find((a) => a.key === key) ?? list[0]!;
    return (
        <div className="space-y-3" data-testid="preview-automations">
            <div className="flex flex-wrap gap-1.5">
                {list.map((a) => (
                    <button
                        key={a.key}
                        type="button"
                        aria-pressed={a.key === current.key}
                        onClick={() => setKey(a.key)}
                        className={cn(
                            'rounded-md border px-2.5 py-1 text-xs',
                            a.key === current.key
                                ? 'border-primary bg-primary/10 font-medium'
                                : 'hover:bg-muted',
                        )}
                    >
                        {a.name}
                    </button>
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="outline">{t('market.preview.disabled')}</Badge>
                <span className="text-muted-foreground">
                    {current.description}
                </span>
            </div>
            <ReactFlowProvider key={current.key}>
                <AutomationCanvas automation={current} />
            </ReactFlowProvider>
        </div>
    );
}

/** One automation on the editor's canvas, read-only. */
function AutomationCanvas({ automation }: { automation: AutomationPreview }) {
    const t = useT();
    const graph = useMemo(
        () => graphFromSteps(automation.steps, undefined),
        [automation.steps],
    );
    const ctx: CanvasContextValue = useMemo(
        () => ({
            t,
            problems: {},
            triggerLabel: triggerLabel(automation.trigger_type, t),
            triggerSummary: describeTrigger(
                automation.trigger_type,
                automation.trigger,
                t,
            ),
            lookup: { groups: new Map(), users: new Map() },
            readOnly: true,
        }),
        [t, automation],
    );
    return (
        <div
            data-testid="preview-canvas"
            className="automation-canvas relative h-[420px] overflow-hidden rounded-xl border bg-card"
        >
            <CanvasContext value={ctx}>
                <FlowCanvas
                    defaultNodes={graph.nodes}
                    defaultEdges={graph.edges}
                    nodesDraggable={false}
                    nodesConnectable={false}
                    edgesReconnectable={false}
                    elementsSelectable={false}
                    deleteKeyCode={null}
                />
            </CanvasContext>
        </div>
    );
}

/** The body's examples ({{1}} → first example …) shown in the bubble. */
function bodyExamples(
    components: TemplatePreview['components'],
): Record<string, string> {
    const body = components.find((c) => c.type === 'BODY');
    const ex = (body?.example as { body_text?: unknown[][] } | undefined)
        ?.body_text?.[0];
    const out: Record<string, string> = {};
    (ex ?? []).forEach((v, i) => {
        out[String(i + 1)] = String(v);
    });
    return out;
}

function Templates({ list }: { list: TemplatePreview[] }) {
    const t = useT();
    return (
        <ul
            className="grid gap-4 sm:grid-cols-2"
            data-testid="preview-templates"
        >
            {list.map((tpl) => (
                <li key={tpl.key} className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                        <span className="font-mono text-xs">{tpl.name}</span>
                        <Badge variant="outline">{tpl.category}</Badge>
                        <Badge variant="secondary">
                            {t('market.preview.draft')}
                        </Badge>
                    </div>
                    <WhatsAppPreview
                        components={tpl.components}
                        category={tpl.category}
                        literal={{ body: bodyExamples(tpl.components) }}
                        className="flex-1"
                    />
                </li>
            ))}
        </ul>
    );
}

type Rule = { field?: string; operator?: string; value?: unknown };
type Group = { op?: string; not?: boolean; rules?: (Rule | Group)[] };

function ruleText(r: Rule, t: Translate): string {
    const field = String(r.field ?? '');
    const kind = fieldKind(field);
    const label = t(`contacts.segments.fields.${field}` as MessageKey);
    const op = t(
        `contacts.segments.ops.${kind}.${String(r.operator ?? '')}` as MessageKey,
    );
    const v = r.value;
    const value = Array.isArray(v)
        ? v.join(', ')
        : v === undefined || v === null
          ? ''
          : String(v);
    return [label, op, value].filter(Boolean).join(' ');
}

function Rules({ node, t }: { node: Group; t: Translate }) {
    const head = node.not
        ? t('market.preview.segmentNone')
        : node.op === 'or'
          ? t('market.preview.segmentAny')
          : t('market.preview.segmentAll');
    return (
        <div className="space-y-1">
            <p className="text-xs text-muted-foreground">{head}</p>
            <ul className="list-disc space-y-1 pl-5">
                {(node.rules ?? []).map((r, i) => (
                    <li key={i}>
                        {'rules' in r ? (
                            <Rules node={r as Group} t={t} />
                        ) : (
                            ruleText(r as Rule, t)
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
}

function Segment({ segment }: { segment: SegmentPreview }) {
    const t = useT();
    const def = segment.definition as Group & Rule;
    return (
        <li className="space-y-1.5 text-sm">
            <p className="font-medium">{segment.name}</p>
            {segment.description && (
                <p className="text-xs text-muted-foreground">
                    {segment.description}
                </p>
            )}
            {'rules' in def ? (
                <Rules node={def} t={t} />
            ) : (
                <p>{ruleText(def, t)}</p>
            )}
        </li>
    );
}
