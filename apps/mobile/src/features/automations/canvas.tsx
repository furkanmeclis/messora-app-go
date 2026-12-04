import {
    ListOrdered,
    Maximize2,
    Workflow,
    ZoomIn,
    ZoomOut,
} from 'lucide-react-native';
import { createElement, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { G, Path, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { GroupBox, SheetButton, SheetIcon } from '@/ui/kit';

import type { Automation } from './api';
import { stepLabel, stepText, triggerDetail, triggerLabel } from './format';
import { stepLook, triggerIcon } from './look';
import { Line } from './parts';
import {
    buildFlow,
    edgePath,
    outline,
    type FlowNode,
    type Step,
} from './graph';

const ZOOMS = [0.4, 0.55, 0.7, 0.85, 1, 1.25];

/**
 * The automation's flow, read-only: nodes as cards, connectors drawn with
 * SVG, scrolled in both directions and zoomed with buttons. A run's trace
 * (`visited`) dims the steps it did not reach. Screen readers get the
 * whole flow as one label (the outline lists it step by step).
 */
export function FlowCanvas({
    automation,
    visited,
    stopId,
    height = 420,
}: {
    automation: Pick<
        Automation,
        'name' | 'steps' | 'layout' | 'trigger_type' | 'trigger'
    >;
    visited?: readonly string[];
    /** The step a failed or waiting run stopped at. */
    stopId?: string;
    height?: number;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing, radius } = useTheme();
    const flow = useMemo(
        () => buildFlow(automation.steps as Step[], automation.layout),
        [automation.steps, automation.layout],
    );
    const [zi, setZi] = useState(2);
    const zoom = ZOOMS[zi]!;
    const ran = visited && visited.length ? new Set(visited) : undefined;
    const byId = new Map(flow.nodes.map((n) => [n.id, n]));
    const a11y = [
        t('automations.canvas.label', { name: automation.name }),
        `${t('automations.when')}: ${triggerLabel(t, automation.trigger_type)}`,
        ...outline(automation.steps as Step[]).map(
            (o) =>
                `${o.branch ? t(`automations.canvas.${o.branch}`) + ': ' : ''}${stepLabel(t, o.step.type)}${
                    ran
                        ? ` (${ran.has(o.id) ? t('automations.canvas.ran') : t('automations.canvas.notReached')})`
                        : ''
                }`,
        ),
    ].join('. ');

    const W = flow.width;
    const H = flow.height;
    return (
        <View
            style={{
                height,
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surfaceSunken,
                overflow: 'hidden',
            }}
        >
            <ScrollView
                testID="automation-canvas"
                accessible
                accessibilityLabel={a11y}
                nestedScrollEnabled
                contentContainerStyle={{ minHeight: height }}
            >
                <ScrollView
                    horizontal
                    nestedScrollEnabled
                    importantForAccessibility="no-hide-descendants"
                >
                    <View style={{ width: W * zoom, height: H * zoom }}>
                        <View
                            style={{
                                width: W,
                                height: H,
                                transform: [
                                    { translateX: (W * zoom - W) / 2 },
                                    { translateY: (H * zoom - H) / 2 },
                                    { scale: zoom },
                                ],
                            }}
                        >
                            <Svg
                                width={W}
                                height={H}
                                style={{ position: 'absolute' }}
                            >
                                {flow.edges.map((e) => {
                                    const s = byId.get(e.source)!;
                                    const tg = byId.get(e.target)!;
                                    const p = edgePath(s, tg, e.output);
                                    const lit =
                                        !ran ||
                                        (ran.has(e.target) &&
                                            (e.source === 'trigger' ||
                                                ran.has(e.source)));
                                    return (
                                        <G key={`${e.source}:${e.output}`}>
                                            <Path
                                                d={p.d}
                                                stroke={
                                                    lit && ran
                                                        ? colors.primary
                                                        : colors.borderStrong
                                                }
                                                strokeWidth={lit && ran ? 3 : 2}
                                                fill="none"
                                            />
                                            {e.output !== 'out' ? (
                                                <SvgText
                                                    x={p.labelX}
                                                    y={p.labelY}
                                                    fill={colors.textMuted}
                                                    fontSize={13}
                                                    textAnchor="middle"
                                                >
                                                    {t(
                                                        e.output === 'next'
                                                            ? 'automations.canvas.then'
                                                            : `automations.canvas.${e.output}`,
                                                    )}
                                                </SvgText>
                                            ) : null}
                                        </G>
                                    );
                                })}
                            </Svg>
                            {flow.nodes.map((n) => (
                                <NodeCard
                                    key={n.id}
                                    node={n}
                                    automation={automation}
                                    dim={Boolean(
                                        ran &&
                                        n.kind === 'step' &&
                                        !ran.has(n.id),
                                    )}
                                    stop={n.id === stopId}
                                    intl={intl}
                                />
                            ))}
                        </View>
                    </View>
                </ScrollView>
            </ScrollView>
            <View
                style={{
                    position: 'absolute',
                    right: spacing.sm,
                    bottom: spacing.sm,
                    flexDirection: 'row',
                    gap: spacing.xxs,
                    backgroundColor: colors.surface,
                    borderRadius: radius.full,
                    borderWidth: 1,
                    borderColor: colors.border,
                }}
            >
                <ZoomButton
                    testID="canvas-zoom-out"
                    icon={ZoomOut}
                    label={t('automations.canvas.zoomOut')}
                    disabled={zi === 0}
                    onPress={() => setZi((z) => Math.max(0, z - 1))}
                />
                <ZoomButton
                    icon={Maximize2}
                    label={t('automations.canvas.fit')}
                    onPress={() => setZi(4)}
                />
                <ZoomButton
                    testID="canvas-zoom-in"
                    icon={ZoomIn}
                    label={t('automations.canvas.zoomIn')}
                    disabled={zi === ZOOMS.length - 1}
                    onPress={() =>
                        setZi((z) => Math.min(ZOOMS.length - 1, z + 1))
                    }
                />
            </View>
        </View>
    );
}

function NodeCard({
    node,
    automation,
    dim,
    stop,
    intl,
}: {
    node: FlowNode;
    automation: Pick<Automation, 'trigger_type' | 'trigger'>;
    dim: boolean;
    stop: boolean;
    intl: string;
}) {
    const { t } = useI18n();
    const { colors, spacing, radius } = useTheme();
    const trigger = node.kind === 'trigger';
    const step = node.step;
    const cond = step?.type === 'condition';
    const title = trigger
        ? triggerLabel(t, automation.trigger_type)
        : stepLabel(t, step!.type);
    const detail = trigger
        ? triggerDetail(t, automation, intl)
        : stepText(t, step!, intl);
    return (
        <View
            testID={`flow-node-${node.id}`}
            style={{
                position: 'absolute',
                left: node.x,
                top: node.y,
                width: node.width,
                height: node.height,
                padding: spacing.md,
                gap: spacing.xxs,
                borderRadius: radius.lg,
                borderWidth: stop ? 2 : 1,
                borderColor: stop
                    ? colors.danger
                    : trigger
                      ? colors.primary
                      : colors.border,
                backgroundColor: trigger ? colors.primarySoft : colors.surface,
                opacity: dim ? 0.4 : 1,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xs,
                }}
            >
                {createElement(
                    trigger
                        ? triggerIcon(automation.trigger_type)
                        : stepLook(step!.type).icon,
                    {
                        size: 16,
                        color: trigger
                            ? colors.onPrimarySoft
                            : colors.textMuted,
                    },
                )}
                <Line role="caption" muted numberOfLines={1} maxScale={1}>
                    {trigger ? t('automations.when') : t('automations.then')}
                </Line>
            </View>
            <Line role="bodyStrong" numberOfLines={1} maxScale={1}>
                {title}
            </Line>
            {detail ? (
                <Line
                    role="caption"
                    muted
                    numberOfLines={cond ? 3 : 2}
                    maxScale={1}
                >
                    {detail}
                </Line>
            ) : null}
        </View>
    );
}

/**
 * The flow from top to bottom: what starts it, then each step with its icon
 * on a line, the branches of a condition set in. This is how a phone (and a
 * screen reader) reads an automation best; the canvas is the drawing.
 */
export function StepOutline({
    automation,
    visited,
    stopId,
}: {
    automation: Pick<Automation, 'steps' | 'trigger_type' | 'trigger'>;
    visited?: readonly string[];
    stopId?: string;
}) {
    const { t, intl } = useI18n();
    const ran = visited && visited.length ? new Set(visited) : undefined;
    const items = outline(automation.steps as Step[]);
    return (
        <View
            testID="automation-outline"
            accessibilityLabel={t('automations.canvas.outline')}
        >
            <OutlineRow
                kicker={t('automations.when')}
                title={triggerLabel(t, automation.trigger_type)}
                detail={triggerDetail(t, automation, intl)}
                icon={<SheetIcon icon={triggerIcon(automation.trigger_type)} />}
                last={items.length === 0}
            />
            {items.map((o, i) => {
                const look = stepLook(o.step.type);
                const reached = !ran || ran.has(o.id);
                return (
                    <OutlineRow
                        key={o.id}
                        depth={o.depth}
                        kicker={
                            o.branch
                                ? t(
                                      o.branch === 'yes'
                                          ? 'automations.canvas.branchYes'
                                          : 'automations.canvas.branchNo',
                                  )
                                : i === 0
                                  ? t('automations.then')
                                  : undefined
                        }
                        title={stepLabel(t, o.step.type)}
                        detail={stepText(t, o.step, intl)}
                        status={
                            ran
                                ? t(
                                      reached
                                          ? 'automations.canvas.ran'
                                          : 'automations.canvas.notReached',
                                  )
                                : undefined
                        }
                        dim={!reached}
                        icon={
                            <SheetIcon
                                icon={look.icon}
                                tone={o.id === stopId ? 'danger' : look.tone}
                            />
                        }
                        last={i === items.length - 1}
                    />
                );
            })}
        </View>
    );
}

function OutlineRow({
    icon,
    kicker,
    title,
    detail,
    status,
    depth = 0,
    dim,
    last,
}: {
    icon: ReactNode;
    kicker?: string;
    title: string;
    detail?: string;
    status?: string;
    depth?: number;
    dim?: boolean;
    last: boolean;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            accessible
            accessibilityLabel={[kicker, title, detail, status]
                .filter(Boolean)
                .join(', ')}
            style={{
                flexDirection: 'row',
                gap: spacing.md,
                // Deep flows keep room for their words.
                marginLeft: Math.min(depth, 3) * spacing.xl,
                opacity: dim ? 0.45 : 1,
            }}
        >
            <View style={{ alignItems: 'center' }}>
                {icon}
                {last ? null : (
                    <View
                        style={{
                            flex: 1,
                            width: 2,
                            minHeight: 14,
                            marginVertical: 3,
                            borderRadius: 1,
                            backgroundColor: colors.border,
                        }}
                    />
                )}
            </View>
            <View
                style={{
                    flex: 1,
                    justifyContent: 'center',
                    minHeight: 34,
                    paddingBottom: last ? 0 : spacing.lg,
                }}
            >
                {kicker ? (
                    <Line role="caption" color={colors.primary}>
                        {kicker}
                    </Line>
                ) : null}
                <Line role="bodyStrong">{title}</Line>
                {detail ? (
                    <Line role="footnote" muted numberOfLines={4}>
                        {detail}
                    </Line>
                ) : null}
            </View>
        </View>
    );
}

/** The flow as steps, or as the panel's drawing. */
export function FlowView({
    automation,
    visited,
    stopId,
}: {
    automation: Automation;
    visited?: readonly string[];
    stopId?: string;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const [diagram, setDiagram] = useState(false);
    return (
        <View style={{ gap: spacing.xs }}>
            {diagram ? (
                <FlowCanvas
                    automation={automation}
                    visited={visited}
                    stopId={stopId}
                />
            ) : (
                <GroupBox>
                    <StepOutline
                        automation={automation}
                        visited={visited}
                        stopId={stopId}
                    />
                </GroupBox>
            )}
            <SheetButton
                testID="flow-view"
                plain
                icon={diagram ? ListOrdered : Workflow}
                label={t(
                    diagram
                        ? 'automations.view.steps'
                        : 'automations.view.diagram',
                )}
                onPress={() => setDiagram((d) => !d)}
            />
        </View>
    );
}

/** A round icon button of the canvas's zoom bar. */
function ZoomButton({
    icon: Icon,
    label,
    onPress,
    disabled,
    testID,
}: {
    icon: typeof ZoomIn;
    label: string;
    onPress: () => void;
    disabled?: boolean;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={onPress}
            hitSlop={4}
            style={{
                width: 40,
                height: 40,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: disabled ? 0.4 : 1,
            }}
        >
            <Icon color={colors.primary} size={20} />
        </Pressable>
    );
}
