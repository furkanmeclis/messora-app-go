// Inbox widget, Android (WIDGETS.md §4.4, §7): one layout for every size,
// a fixed header and count chips over a list that scrolls when the widget
// is short. Runs in the widget runtime (see inbox-widget.ios.tsx): only
// the components and modifiers Android widgets support, no spreads.
import {
    Box,
    Column,
    Image,
    LazyColumn,
    Row,
    Spacer,
    Text,
} from '@expo/ui/jetpack-compose';
import {
    background,
    cornerRadius,
    fillMaxSize,
    fillMaxWidth,
    height,
    padding,
    paddingAll,
    size,
    width,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { initialInbox } from './initial-props';
import type { InboxProps, WidgetConversation } from './types';

const MessoraInbox = (props: InboxProps, env: WidgetEnvironment) => {
    'widget';
    const dark = env.colorScheme === 'dark';
    const c = dark
        ? {
              surface: '#13141A',
              text: '#F3F3F6',
              muted: '#A2A4AC',
              border: '#2B2C31',
              primary: '#7D87FE',
              primarySoft: '#23274D',
              onPrimarySoft: '#DDE3FF',
              successSoft: '#12301F',
              onSuccessSoft: '#9BE3B9',
              warningSoft: '#3A2A0C',
              onWarningSoft: '#FFD894',
          }
        : {
              surface: '#FFFFFF',
              text: '#121319',
              muted: '#5A5C65',
              border: '#E0E1E7',
              primary: '#4B4AD6',
              primarySoft: '#E8EDFF',
              onPrimarySoft: '#2E2B8B',
              successSoft: '#E3F5EB',
              onSuccessSoft: '#0B5A34',
              warningSoft: '#FFF3DA',
              onWarningSoft: '#6B4300',
          };
    const t = props.t;
    const img = props.img;
    const mark = dark ? img.markDark : img.markLight;
    const hasData = props.state === 'ok' || props.state === 'locked';

    const Header = () => (
        <Row modifiers={[fillMaxWidth()]} verticalAlignment="center">
            {mark ? (
                <Image source={{ uri: mark }} modifiers={[size(20, 20)]} />
            ) : null}
            <Spacer modifiers={[width(6)]} />
            <Text
                color={c.text}
                maxLines={1}
                style={{ typography: 'titleSmall' }}
            >
                {t.inbox}
            </Text>
            <Spacer modifiers={[width(8)]} />
            {hasData && !props.showContent ? (
                <Image
                    source={{ uri: dark ? img.eyeOffDark : img.eyeOffLight }}
                    modifiers={[size(12, 12)]}
                />
            ) : null}
            {hasData && !props.showContent ? (
                <Spacer modifiers={[width(4)]} />
            ) : null}
            <Text
                color={c.muted}
                maxLines={1}
                style={{ typography: 'labelSmall' }}
            >
                {props.updated}
            </Text>
        </Row>
    );

    const Chip = (p: {
        value: string;
        label: string;
        bg: string;
        fg: string;
    }) => (
        <Column
            modifiers={[
                background(p.bg),
                cornerRadius(12),
                padding(10, 8, 10, 8),
            ]}
        >
            <Text
                color={p.fg}
                maxLines={1}
                style={{ typography: 'titleMedium', fontWeight: 'bold' }}
            >
                {p.value}
            </Text>
            <Text
                color={p.fg}
                maxLines={1}
                style={{ typography: 'labelSmall' }}
            >
                {p.label}
            </Text>
        </Column>
    );

    const ConversationRow = (p: { row: WidgetConversation }) => {
        const r = p.row;
        return (
            <Row
                modifiers={[fillMaxWidth(), padding(0, 8, 0, 8)]}
                verticalAlignment="center"
            >
                <Box
                    modifiers={[
                        size(32, 32),
                        cornerRadius(16),
                        background(r.avatar),
                    ]}
                    contentAlignment="center"
                >
                    <Text color="#FFFFFF" style={{ typography: 'labelMedium' }}>
                        {r.initials}
                    </Text>
                </Box>
                <Spacer modifiers={[width(10)]} />
                <Column modifiers={[fillMaxWidth(0.78)]}>
                    <Text
                        color={c.text}
                        maxLines={1}
                        overflow="ellipsis"
                        style={{
                            typography: 'bodyMedium',
                            fontWeight: r.unread ? 'bold' : 'normal',
                        }}
                    >
                        {r.name}
                    </Text>
                    <Text
                        color={c.muted}
                        maxLines={1}
                        overflow="ellipsis"
                        style={{ typography: 'bodySmall' }}
                    >
                        {r.preview}
                    </Text>
                </Column>
                <Spacer modifiers={[width(6)]} />
                <Column horizontalAlignment="end">
                    <Text
                        color={r.unread ? c.primary : c.muted}
                        maxLines={1}
                        style={{ typography: 'labelSmall' }}
                    >
                        {r.time}
                    </Text>
                    {r.unread ? (
                        <Box
                            modifiers={[
                                size(8, 8),
                                cornerRadius(4),
                                background(c.primary),
                            ]}
                        />
                    ) : null}
                </Column>
            </Row>
        );
    };

    const Message = () => {
        const icon =
            props.state === 'signedOut'
                ? dark
                    ? img.lockDark
                    : img.lockLight
                : props.state === 'error'
                  ? dark
                      ? img.warningDark
                      : img.warningLight
                  : dark
                    ? img.eyeOffDark
                    : img.eyeOffLight;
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
            <Column
                modifiers={[
                    fillMaxSize(),
                    background(c.surface),
                    cornerRadius(24),
                    paddingAll(14),
                ]}
            >
                <Header />
                <Spacer modifiers={[height(12)]} />
                {icon ? (
                    <Image source={{ uri: icon }} modifiers={[size(22, 22)]} />
                ) : null}
                <Spacer modifiers={[height(6)]} />
                <Text
                    color={c.text}
                    maxLines={2}
                    style={{ typography: 'titleSmall' }}
                >
                    {title}
                </Text>
                {body ? (
                    <Text
                        color={c.muted}
                        maxLines={2}
                        style={{ typography: 'bodySmall' }}
                    >
                        {body}
                    </Text>
                ) : null}
            </Column>
        );
    };

    if (!hasData) return <Message />;

    const rows = props.conversations;
    return (
        <Column
            modifiers={[
                fillMaxSize(),
                background(c.surface),
                cornerRadius(24),
                paddingAll(14),
            ]}
        >
            <Header />
            <Spacer modifiers={[height(10)]} />
            <Row modifiers={[fillMaxWidth()]}>
                <Chip
                    value={props.countText.unread}
                    label={t.unread}
                    bg={c.primarySoft}
                    fg={c.onPrimarySoft}
                />
                <Spacer modifiers={[width(6)]} />
                <Chip
                    value={props.countText.unassigned}
                    label={t.unassigned}
                    bg={c.warningSoft}
                    fg={c.onWarningSoft}
                />
                <Spacer modifiers={[width(6)]} />
                <Chip
                    value={props.countText.mine}
                    label={t.mine}
                    bg={c.successSoft}
                    fg={c.onSuccessSoft}
                />
            </Row>
            <Spacer modifiers={[height(8)]} />
            {rows.length === 0 ? (
                <Column>
                    <Text color={c.text} style={{ typography: 'titleSmall' }}>
                        {t.emptyTitle}
                    </Text>
                    <Text
                        color={c.muted}
                        maxLines={2}
                        style={{ typography: 'bodySmall' }}
                    >
                        {t.emptyBody}
                    </Text>
                </Column>
            ) : (
                <LazyColumn modifiers={[fillMaxWidth()]}>
                    {rows.map((r, i) => (
                        <Column key={r.id} modifiers={[fillMaxWidth()]}>
                            {i > 0 ? (
                                <Box
                                    modifiers={[
                                        fillMaxWidth(),
                                        height(1),
                                        background(c.border),
                                    ]}
                                />
                            ) : null}
                            <ConversationRow row={r} />
                        </Column>
                    ))}
                </LazyColumn>
            )}
        </Column>
    );
};

export default createWidget('MessoraInbox', MessoraInbox, initialInbox);
