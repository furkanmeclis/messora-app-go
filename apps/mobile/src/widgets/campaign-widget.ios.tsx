// Campaign widget, iOS (WIDGETS.md §4.5–4.6, §7). Runs in the widget
// runtime: see inbox-widget.ios.tsx for the rules.
import {
    Circle,
    Gauge,
    HStack,
    Image,
    ProgressView,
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
    gaugeStyle,
    lineLimit,
    minimumScaleFactor,
    monospacedDigit,
    padding,
    progressViewStyle,
    resizable,
    shapes,
    tint,
    widgetAccentedRenderingMode,
    widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { initialCampaign } from './initial-props';
import type { CampaignProps, CampaignStage } from './types';

const MessoraCampaign = (props: CampaignProps, env: WidgetEnvironment) => {
    'widget';
    const dark = env.colorScheme === 'dark';
    const c = dark
        ? {
              surface: '#13141A',
              sunken: '#0F1015',
              text: '#F3F3F6',
              muted: '#A2A4AC',
              primary: '#7D87FE',
              primary60: 'rgba(125,135,254,0.6)',
              success: '#47B777',
              primarySoft: '#23274D',
              onPrimarySoft: '#DDE3FF',
              successSoft: '#12301F',
              onSuccessSoft: '#9BE3B9',
              warningSoft: '#3A2A0C',
              onWarningSoft: '#FFD894',
              dangerSoft: '#3B1A1D',
              onDangerSoft: '#FFB9BB',
          }
        : {
              surface: '#FFFFFF',
              sunken: '#F1F2F7',
              text: '#121319',
              muted: '#5A5C65',
              primary: '#4B4AD6',
              primary60: 'rgba(75,74,214,0.6)',
              success: '#13804B',
              primarySoft: '#E8EDFF',
              onPrimarySoft: '#2E2B8B',
              successSoft: '#E3F5EB',
              onSuccessSoft: '#0B5A34',
              warningSoft: '#FFF3DA',
              onWarningSoft: '#6B4300',
              dangerSoft: '#FDECEC',
              onDangerSoft: '#8F1416',
          };
    const family = env.widgetFamily || 'systemSmall';
    const t = props.t;
    const mark = dark ? props.img.markDark : props.img.markLight;
    const campaign = props.campaign;

    // §5.3: soft colours per status.
    const status = campaign ? campaign.status : 'completed';
    const pillBg =
        status === 'paused'
            ? c.warningSoft
            : status === 'completed'
              ? c.successSoft
              : status === 'failed' || status === 'cancelled'
                ? c.dangerSoft
                : c.primarySoft;
    const pillFg =
        status === 'paused'
            ? c.onWarningSoft
            : status === 'completed'
              ? c.onSuccessSoft
              : status === 'failed' || status === 'cancelled'
                ? c.onDangerSoft
                : c.onPrimarySoft;

    const stage = (key: string): CampaignStage | null => {
        if (!campaign) return null;
        return campaign.stages.filter((s) => s.key === key)[0] || null;
    };
    const stageColour = (key: string) =>
        key === 'sent'
            ? c.muted
            : key === 'delivered'
              ? c.primary60
              : key === 'read'
                ? c.primary
                : c.success;

    const Header = (p: { size: number; pill: boolean }) => (
        <HStack spacing={5}>
            {mark ? (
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
                    systemName="megaphone.fill"
                    size={p.size - 3}
                    color={c.primary}
                />
            )}
            <Text
                modifiers={[
                    font({ size: 12, weight: 'semibold' }),
                    foregroundStyle(c.muted),
                    lineLimit(1),
                ]}
            >
                {t.campaign}
            </Text>
            <Spacer />
            {campaign && p.pill ? (
                <Text
                    modifiers={[
                        font({ size: 11, weight: 'semibold' }),
                        foregroundStyle(pillFg),
                        lineLimit(1),
                        padding({ horizontal: 7, vertical: 3 }),
                        background(
                            pillBg,
                            shapes.roundedRectangle({ cornerRadius: 6 }),
                        ),
                    ]}
                >
                    {campaign.statusLabel}
                </Text>
            ) : null}
            {campaign && !p.pill ? (
                <Circle
                    modifiers={[
                        frame({ width: 8, height: 8 }),
                        foregroundStyle(pillFg),
                    ]}
                />
            ) : null}
        </HStack>
    );

    const Updated = () => (
        <Text
            modifiers={
                props.stale
                    ? [
                          font({ size: 10, weight: 'medium' }),
                          foregroundStyle(c.onWarningSoft),
                          lineLimit(1),
                          padding({ horizontal: 6, vertical: 2 }),
                          background(
                              c.warningSoft,
                              shapes.roundedRectangle({ cornerRadius: 5 }),
                          ),
                      ]
                    : [
                          font({ size: 10 }),
                          foregroundStyle(c.muted),
                          lineLimit(1),
                      ]
            }
        >
            {props.stale ? props.updatedStale : props.updated}
        </Text>
    );

    const Message = (p: {
        icon:
            | 'lock.fill'
            | 'exclamationmark.triangle.fill'
            | 'eye.slash.fill'
            | 'megaphone.fill';
        title: string;
        body: string;
    }) => (
        <VStack
            alignment="leading"
            spacing={6}
            modifiers={[
                containerBackground(c.surface, 'widget'),
                widgetURL(props.url),
            ]}
        >
            <Header size={16} pill={false} />
            <Spacer />
            <Image systemName={p.icon} size={20} color={c.muted} />
            <Text
                modifiers={[
                    font({ size: 14, weight: 'semibold' }),
                    foregroundStyle(c.text),
                    lineLimit(2),
                ]}
            >
                {p.title}
            </Text>
            {p.body ? (
                <Text
                    modifiers={[
                        font({ size: 12 }),
                        foregroundStyle(c.muted),
                        lineLimit(2),
                    ]}
                >
                    {p.body}
                </Text>
            ) : null}
            <Spacer />
        </VStack>
    );

    if (props.state === 'signedOut')
        return (
            <Message
                icon="lock.fill"
                title={t.signedOutTitle}
                body={family === 'systemSmall' ? '' : t.signedOutBody}
            />
        );
    if (props.state === 'error')
        return (
            <Message
                icon="exclamationmark.triangle.fill"
                title={t.errorTitle}
                body={family === 'systemSmall' ? '' : t.errorBody}
            />
        );
    if (props.state === 'noAccess')
        return (
            <Message
                icon="eye.slash.fill"
                title={t.noAccessCampaigns}
                body=""
            />
        );
    if (!campaign)
        return (
            <Message
                icon="megaphone.fill"
                title={t.noCampaignTitle}
                body={t.noCampaignBody}
            />
        );

    const read = stage('read');
    const replied = stage('replied');

    if (family === 'systemSmall')
        return (
            <VStack
                alignment="leading"
                spacing={2}
                modifiers={[
                    containerBackground(c.surface, 'widget'),
                    widgetURL(campaign.url),
                ]}
            >
                <Header size={16} pill={false} />
                <Text
                    modifiers={[
                        font({ size: 14, weight: 'semibold' }),
                        foregroundStyle(c.text),
                        lineLimit(2),
                    ]}
                >
                    {campaign.name}
                </Text>
                <Spacer />
                <HStack>
                    <Spacer />
                    {/* The label sits over the ring: the widget runtime does
                        not draw Gauge's currentValueLabel. */}
                    <ZStack modifiers={[frame({ width: 64, height: 64 })]}>
                        <Gauge
                            value={read ? read.ratio : 0}
                            min={0}
                            max={1}
                            modifiers={[
                                gaugeStyle('circularCapacity'),
                                tint(c.primary),
                                frame({ width: 64, height: 64 }),
                            ]}
                        />
                        <VStack spacing={0}>
                            <Text
                                modifiers={[
                                    font({ size: 15, weight: 'bold' }),
                                    monospacedDigit(),
                                    foregroundStyle(c.text),
                                    lineLimit(1),
                                    minimumScaleFactor(0.6),
                                ]}
                            >
                                {read ? read.pct : ''}
                            </Text>
                            <Text
                                modifiers={[
                                    font({ size: 9 }),
                                    foregroundStyle(c.muted),
                                    lineLimit(1),
                                ]}
                            >
                                {t.readShort}
                            </Text>
                        </VStack>
                    </ZStack>
                    <Spacer />
                </HStack>
                <Spacer />
                <Text
                    modifiers={[
                        font({ size: 11, weight: 'medium' }),
                        foregroundStyle(c.success),
                        lineLimit(1),
                    ]}
                >
                    {(replied ? replied.value : '0') + ' ' + t.repliedShort}
                </Text>
            </VStack>
        );

    // systemMedium: the funnel.
    return (
        <VStack
            alignment="leading"
            spacing={6}
            modifiers={[
                containerBackground(c.surface, 'widget'),
                widgetURL(campaign.url),
            ]}
        >
            <Header size={16} pill />
            <VStack alignment="leading" spacing={1}>
                <Text
                    modifiers={[
                        font({ size: 15, weight: 'semibold' }),
                        foregroundStyle(c.text),
                        lineLimit(1),
                    ]}
                >
                    {campaign.name}
                </Text>
                <Text
                    modifiers={[
                        font({ size: 11 }),
                        foregroundStyle(c.muted),
                        lineLimit(1),
                    ]}
                >
                    {campaign.when
                        ? campaign.totalLabel + ' · ' + campaign.when
                        : campaign.totalLabel}
                </Text>
            </VStack>
            {campaign.stages.map((s) => (
                <HStack key={s.key} spacing={6}>
                    <Text
                        modifiers={[
                            font({ size: 12 }),
                            foregroundStyle(c.muted),
                            lineLimit(1),
                            frame({ width: 78, alignment: 'leading' }),
                        ]}
                    >
                        {s.label}
                    </Text>
                    <ProgressView
                        value={s.ratio}
                        modifiers={[
                            progressViewStyle('linear'),
                            tint(stageColour(s.key)),
                        ]}
                    />
                    <Text
                        modifiers={[
                            font({ size: 12, weight: 'semibold' }),
                            monospacedDigit(),
                            foregroundStyle(c.text),
                            lineLimit(1),
                            frame({ width: 52, alignment: 'trailing' }),
                        ]}
                    >
                        {s.value}
                    </Text>
                    <Text
                        modifiers={[
                            font({ size: 11 }),
                            monospacedDigit(),
                            foregroundStyle(c.muted),
                            lineLimit(1),
                            frame({ width: 36, alignment: 'trailing' }),
                        ]}
                    >
                        {s.pct}
                    </Text>
                </HStack>
            ))}
            <Spacer />
            <HStack>
                <Spacer />
                <Updated />
            </HStack>
        </VStack>
    );
};

export default createWidget(
    'MessoraCampaign',
    MessoraCampaign,
    initialCampaign,
);
