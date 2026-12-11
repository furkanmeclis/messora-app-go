// Inbox widget, iOS (WIDGETS.md §4.1–4.3, §7). The function below runs in
// the widget extension's own runtime: no hooks, no module scope, no Intl.
// Components and modifiers of @expo/ui are globals there; the imports are
// for types and the editor only. Avoid spreads and array destructuring
// (Babel would call helpers the widget runtime does not have).
import {
    Circle,
    HStack,
    Image,
    Link,
    Rectangle,
    Spacer,
    Text,
    VStack,
    ZStack,
} from '@expo/ui/swift-ui';
import {
    background,
    containerBackground,
    font,
    foregroundStyle,
    frame,
    lineLimit,
    minimumScaleFactor,
    monospacedDigit,
    padding,
    privacySensitive,
    resizable,
    shapes,
    widgetAccentedRenderingMode,
    widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { initialInbox } from './initial-props';
import type { InboxProps, WidgetConversation } from './types';

const MessoraInbox = (props: InboxProps, env: WidgetEnvironment) => {
    'widget';
    const dark = env.colorScheme === 'dark';
    const c = dark
        ? {
              surface: '#13141A',
              sunken: '#0F1015',
              text: '#F3F3F6',
              muted: '#A2A4AC',
              border: 'rgba(255,255,255,0.10)',
              primary: '#7D87FE',
              primarySoft: '#23274D',
              onPrimarySoft: '#DDE3FF',
              success: '#47B777',
              warningSoft: '#3A2A0C',
              onWarningSoft: '#FFD894',
          }
        : {
              surface: '#FFFFFF',
              sunken: '#F1F2F7',
              text: '#121319',
              muted: '#5A5C65',
              border: '#E0E1E7',
              primary: '#4B4AD6',
              primarySoft: '#E8EDFF',
              onPrimarySoft: '#2E2B8B',
              success: '#13804B',
              warningSoft: '#FFF3DA',
              onWarningSoft: '#6B4300',
          };
    const family = env.widgetFamily || 'systemSmall';
    const t = props.t;
    const mark = dark ? props.img.markDark : props.img.markLight;
    const hasData = props.state === 'ok' || props.state === 'locked';

    const Mark = (p: { size: number }) =>
        mark ? (
            <Image
                uiImage={mark}
                modifiers={[
                    resizable(),
                    widgetAccentedRenderingMode('accentedDesaturated'),
                    frame({ width: p.size, height: p.size }),
                ]}
            />
        ) : (
            <Image
                systemName="bubble.left.fill"
                size={p.size - 2}
                color={c.primary}
            />
        );

    const Header = (p: { size: number; title: number }) => (
        <HStack spacing={5}>
            <Mark size={p.size} />
            <Text
                modifiers={[
                    font({ size: p.title, weight: 'semibold' }),
                    foregroundStyle(c.muted),
                    lineLimit(1),
                ]}
            >
                {t.inbox}
            </Text>
            <Spacer />
        </HStack>
    );

    const Updated = () =>
        props.stale ? (
            <Text
                modifiers={[
                    font({ size: 10, weight: 'medium' }),
                    foregroundStyle(c.onWarningSoft),
                    lineLimit(1),
                    padding({ horizontal: 6, vertical: 2 }),
                    background(
                        c.warningSoft,
                        shapes.roundedRectangle({ cornerRadius: 5 }),
                    ),
                ]}
            >
                {props.updatedStale}
            </Text>
        ) : (
            <HStack spacing={3}>
                {props.showContent ? null : (
                    <Image
                        systemName="eye.slash.fill"
                        size={9}
                        color={c.muted}
                    />
                )}
                <Text
                    modifiers={[
                        font({ size: 10 }),
                        foregroundStyle(c.muted),
                        lineLimit(1),
                    ]}
                >
                    {props.updated}
                </Text>
            </HStack>
        );

    const Pill = (p: { label: string; bg: string; fg: string }) => (
        <Text
            modifiers={[
                font({ size: 11, weight: 'semibold' }),
                foregroundStyle(p.fg),
                lineLimit(1),
                // Shrink before truncating, so the count is never cut off.
                minimumScaleFactor(0.6),
                padding({ horizontal: 7, vertical: 3 }),
                background(p.bg, shapes.roundedRectangle({ cornerRadius: 6 })),
            ]}
        >
            {p.label}
        </Text>
    );

    const Row = (p: { row: WidgetConversation; large: boolean }) => {
        const r = p.row;
        const avatar = p.large ? 36 : 32;
        return (
            <Link destination={r.url}>
                <HStack
                    spacing={10}
                    modifiers={[padding({ vertical: p.large ? 7 : 6 })]}
                >
                    <ZStack
                        modifiers={[
                            frame({ width: avatar, height: avatar }),
                            background(r.avatar, shapes.circle()),
                        ]}
                    >
                        <Text
                            modifiers={[
                                font({ size: 12, weight: 'semibold' }),
                                foregroundStyle('#FFFFFF'),
                            ]}
                        >
                            {r.initials}
                        </Text>
                    </ZStack>
                    <VStack alignment="leading" spacing={1}>
                        <HStack spacing={4}>
                            <Text
                                modifiers={[
                                    font({
                                        size: p.large ? 15 : 14,
                                        weight: r.unread
                                            ? 'semibold'
                                            : 'regular',
                                    }),
                                    foregroundStyle(c.text),
                                    lineLimit(1),
                                    privacySensitive(),
                                ]}
                            >
                                {r.name}
                            </Text>
                            <Spacer />
                            <Text
                                modifiers={[
                                    font({ size: 11 }),
                                    foregroundStyle(
                                        r.unread ? c.primary : c.muted,
                                    ),
                                ]}
                            >
                                {r.time}
                            </Text>
                        </HStack>
                        <HStack spacing={4}>
                            <Text
                                modifiers={[
                                    font({ size: p.large ? 13 : 12 }),
                                    foregroundStyle(c.muted),
                                    lineLimit(1),
                                    privacySensitive(),
                                ]}
                            >
                                {r.preview}
                            </Text>
                            <Spacer />
                            {r.unread ? (
                                <Circle
                                    modifiers={[
                                        frame({ width: 8, height: 8 }),
                                        foregroundStyle(c.primary),
                                    ]}
                                />
                            ) : null}
                        </HStack>
                    </VStack>
                </HStack>
            </Link>
        );
    };

    const Divider = (p: { inset: number }) => (
        <HStack spacing={0}>
            <Spacer modifiers={[frame({ width: p.inset })]} />
            <Rectangle
                modifiers={[frame({ height: 1 }), foregroundStyle(c.border)]}
            />
        </HStack>
    );

    const Rows = (p: { max: number; large: boolean }) => {
        const rows = props.conversations.slice(0, p.max);
        const inset = p.large ? 46 : 42;
        if (rows.length === 0)
            return (
                <VStack alignment="leading" spacing={2}>
                    <Text
                        modifiers={[
                            font({ size: 14, weight: 'semibold' }),
                            foregroundStyle(c.text),
                        ]}
                    >
                        {t.emptyTitle}
                    </Text>
                    <Text
                        modifiers={[
                            font({ size: 12 }),
                            foregroundStyle(c.muted),
                            lineLimit(2),
                        ]}
                    >
                        {t.emptyBody}
                    </Text>
                </VStack>
            );
        return (
            <VStack alignment="leading" spacing={0}>
                {rows.map((r, i) => (
                    <VStack key={r.id} alignment="leading" spacing={0}>
                        {i > 0 ? <Divider inset={inset} /> : null}
                        <Row row={r} large={p.large} />
                    </VStack>
                ))}
                {rows.length < p.max ? (
                    <Text
                        modifiers={[
                            font({ size: 11 }),
                            foregroundStyle(c.muted),
                            padding({ top: 6 }),
                        ]}
                    >
                        {t.noMore}
                    </Text>
                ) : null}
            </VStack>
        );
    };

    // Signed out, no access, first fetch failed: one message.
    const Message = () => {
        const icon =
            props.state === 'signedOut'
                ? 'lock.fill'
                : props.state === 'error'
                  ? 'exclamationmark.triangle.fill'
                  : 'eye.slash.fill';
        const title =
            props.state === 'signedOut'
                ? t.signedOutTitle
                : props.state === 'error'
                  ? t.errorTitle
                  : t.noAccess;
        const body =
            props.state === 'signedOut'
                ? t.signedOutBody
                : props.state === 'error'
                  ? t.errorBody
                  : '';
        return (
            <VStack
                alignment="leading"
                spacing={6}
                modifiers={[
                    containerBackground(c.surface, 'widget'),
                    widgetURL(props.url),
                ]}
            >
                <Header size={17} title={13} />
                <Spacer />
                <Image systemName={icon} size={20} color={c.muted} />
                <Text
                    modifiers={[
                        font({ size: 14, weight: 'semibold' }),
                        foregroundStyle(c.text),
                        lineLimit(2),
                    ]}
                >
                    {title}
                </Text>
                {body && family !== 'systemSmall' ? (
                    <Text
                        modifiers={[
                            font({ size: 12 }),
                            foregroundStyle(c.muted),
                            lineLimit(2),
                        ]}
                    >
                        {body}
                    </Text>
                ) : null}
                <Spacer />
            </VStack>
        );
    };

    if (!hasData) return <Message />;

    const zero = props.counts.unread === 0;

    if (family === 'systemSmall')
        return (
            <VStack
                alignment="leading"
                spacing={0}
                modifiers={[
                    containerBackground(c.surface, 'widget'),
                    widgetURL(props.countUrl.unread),
                ]}
            >
                <Header size={17} title={13} />
                <Spacer />
                <Text
                    modifiers={[
                        font({ size: 44, weight: 'bold' }),
                        monospacedDigit(),
                        foregroundStyle(zero ? c.muted : c.text),
                    ]}
                >
                    {props.countText.unread}
                </Text>
                <Text
                    modifiers={[
                        font({ size: 13, weight: 'medium' }),
                        foregroundStyle(c.primary),
                        lineLimit(1),
                    ]}
                >
                    {zero ? t.allCaughtUp : t.unreadShort}
                </Text>
                <Spacer minLength={8} />
                <HStack spacing={6}>
                    <Pill
                        label={t.unassignedShort}
                        bg={c.warningSoft}
                        fg={c.onWarningSoft}
                    />
                    <Pill
                        label={t.mineShort}
                        bg={c.primarySoft}
                        fg={c.onPrimarySoft}
                    />
                </HStack>
            </VStack>
        );

    if (family === 'systemMedium')
        return (
            <HStack
                spacing={14}
                modifiers={[
                    containerBackground(c.surface, 'widget'),
                    widgetURL(props.url),
                ]}
            >
                <VStack
                    alignment="leading"
                    spacing={0}
                    modifiers={[frame({ width: 96 })]}
                >
                    <Header size={17} title={13} />
                    <Spacer />
                    <Text
                        modifiers={[
                            font({ size: 36, weight: 'bold' }),
                            monospacedDigit(),
                            foregroundStyle(zero ? c.muted : c.text),
                        ]}
                    >
                        {props.countText.unread}
                    </Text>
                    <Text
                        modifiers={[
                            font({ size: 12, weight: 'medium' }),
                            foregroundStyle(c.primary),
                            lineLimit(1),
                        ]}
                    >
                        {zero ? t.allCaughtUp : t.unreadShort}
                    </Text>
                    <Spacer minLength={6} />
                    <Text
                        modifiers={[
                            font({ size: 11 }),
                            foregroundStyle(c.muted),
                            lineLimit(1),
                        ]}
                    >
                        {t.unassignedLine}
                    </Text>
                    <Text
                        modifiers={[
                            font({ size: 11 }),
                            foregroundStyle(c.muted),
                            lineLimit(1),
                        ]}
                    >
                        {t.mineLine}
                    </Text>
                </VStack>
                <Rectangle
                    modifiers={[frame({ width: 1 }), foregroundStyle(c.border)]}
                />
                <VStack alignment="leading" spacing={0}>
                    <Rows max={2} large={false} />
                    <Spacer />
                    <HStack>
                        <Spacer />
                        <Updated />
                    </HStack>
                </VStack>
            </HStack>
        );

    // systemLarge (and systemExtraLarge on iPad).
    const Tile = (p: {
        value: string;
        label: string;
        tint: string;
        url: string;
    }) => (
        <Link destination={p.url}>
            <VStack
                alignment="leading"
                spacing={2}
                modifiers={[
                    padding({ all: 10 }),
                    frame({ maxWidth: 10000, alignment: 'leading' }),
                    background(
                        c.sunken,
                        shapes.roundedRectangle({ cornerRadius: 12 }),
                    ),
                ]}
            >
                <Text
                    modifiers={[
                        font({ size: 24, weight: 'bold' }),
                        monospacedDigit(),
                        foregroundStyle(c.text),
                    ]}
                >
                    {p.value}
                </Text>
                <Text
                    modifiers={[
                        font({ size: 11, weight: 'medium' }),
                        foregroundStyle(p.tint),
                        lineLimit(1),
                    ]}
                >
                    {p.label}
                </Text>
            </VStack>
        </Link>
    );

    return (
        <VStack
            alignment="leading"
            spacing={12}
            modifiers={[
                containerBackground(c.surface, 'widget'),
                widgetURL(props.url),
            ]}
        >
            <HStack spacing={6}>
                <Mark size={22} />
                <Text
                    modifiers={[
                        font({ size: 15, weight: 'semibold' }),
                        foregroundStyle(c.text),
                    ]}
                >
                    {t.inbox}
                </Text>
                <Text
                    modifiers={[
                        font({ size: 13 }),
                        foregroundStyle(c.muted),
                        lineLimit(1),
                    ]}
                >
                    {props.workspace}
                </Text>
                <Spacer />
                <Updated />
            </HStack>
            <HStack spacing={8}>
                <Tile
                    value={props.countText.unread}
                    label={t.unread}
                    tint={c.primary}
                    url={props.countUrl.unread}
                />
                <Tile
                    value={props.countText.unassigned}
                    label={t.unassigned}
                    tint={c.onWarningSoft}
                    url={props.countUrl.unassigned}
                />
                <Tile
                    value={props.countText.mine}
                    label={t.mine}
                    tint={c.success}
                    url={props.countUrl.mine}
                />
            </HStack>
            <Rows max={family === 'systemExtraLarge' ? 6 : 3} large />
            <Spacer />
            <HStack spacing={4}>
                <Text
                    modifiers={[
                        font({ size: 13, weight: 'semibold' }),
                        foregroundStyle(c.primary),
                    ]}
                >
                    {t.openInbox}
                </Text>
                <Image systemName="chevron.right" size={11} color={c.primary} />
            </HStack>
        </VStack>
    );
};

export default createWidget('MessoraInbox', MessoraInbox, initialInbox);
