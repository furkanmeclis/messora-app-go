// Campaign widget, Android (WIDGETS.md §4.6, §7): header, name and the
// sent → delivered → read → replied funnel. Runs in the widget runtime:
// see inbox-widget.android.tsx for the rules.
import {
    Column,
    Image,
    LinearProgressIndicator,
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
import type { ReactNode } from 'react';

import { initialCampaign } from './initial-props';
import type { CampaignProps } from './types';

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
              primary60: '#5359A5',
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
              primary60: '#9392E6',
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
    const t = props.t;
    const img = props.img;
    const mark = dark ? img.markDark : img.markLight;
    const campaign = props.campaign;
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
    const stageColour = (key: string) =>
        key === 'sent'
            ? c.muted
            : key === 'delivered'
              ? c.primary60
              : key === 'read'
                ? c.primary
                : c.success;

    const Header = () => (
        <Row modifiers={[fillMaxWidth()]} verticalAlignment="center">
            {mark ? (
                <Image source={{ uri: mark }} modifiers={[size(20, 20)]} />
            ) : null}
            <Spacer modifiers={[width(6)]} />
            <Text
                color={c.muted}
                maxLines={1}
                style={{ typography: 'titleSmall' }}
            >
                {t.campaign}
            </Text>
            <Spacer modifiers={[width(8)]} />
            {campaign && props.state === 'ok' ? (
                <Text
                    color={pillFg}
                    maxLines={1}
                    style={{ typography: 'labelSmall', fontWeight: 'bold' }}
                    modifiers={[
                        background(pillBg),
                        cornerRadius(6),
                        padding(7, 3, 7, 3),
                    ]}
                >
                    {campaign.statusLabel}
                </Text>
            ) : null}
        </Row>
    );

    const Shell = (p: { children: ReactNode }) => (
        <Column
            modifiers={[
                fillMaxSize(),
                background(c.surface),
                cornerRadius(24),
                paddingAll(14),
            ]}
        >
            {p.children}
        </Column>
    );

    if (props.state !== 'ok' || !campaign) {
        const icon =
            props.state === 'signedOut'
                ? dark
                    ? img.lockDark
                    : img.lockLight
                : props.state === 'error'
                  ? dark
                      ? img.warningDark
                      : img.warningLight
                  : props.state === 'noAccess'
                    ? dark
                        ? img.eyeOffDark
                        : img.eyeOffLight
                    : dark
                      ? img.megaphoneDark
                      : img.megaphoneLight;
        const title =
            props.state === 'signedOut'
                ? t.signedOutTitle
                : props.state === 'error'
                  ? t.errorTitle
                  : props.state === 'noAccess'
                    ? t.noAccessCampaigns
                    : t.noCampaignTitle;
        const body =
            props.state === 'signedOut'
                ? t.signedOutBody
                : props.state === 'error'
                  ? t.errorBody
                  : props.state === 'noAccess'
                    ? ''
                    : t.noCampaignBody;
        return (
            <Shell>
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
            </Shell>
        );
    }

    return (
        <Shell>
            <Header />
            <Spacer modifiers={[height(6)]} />
            <Text
                color={c.text}
                maxLines={1}
                style={{ typography: 'titleSmall' }}
            >
                {campaign.name}
            </Text>
            <Text
                color={c.muted}
                maxLines={1}
                style={{ typography: 'labelSmall' }}
            >
                {campaign.when
                    ? campaign.totalLabel + ' · ' + campaign.when
                    : campaign.totalLabel}
            </Text>
            <Spacer modifiers={[height(6)]} />
            {campaign.stages.map((s) => (
                <Row
                    key={s.key}
                    modifiers={[fillMaxWidth(), padding(0, 2, 0, 2)]}
                    verticalAlignment="center"
                >
                    <Text
                        color={c.muted}
                        maxLines={1}
                        style={{ typography: 'labelMedium' }}
                        modifiers={[width(78)]}
                    >
                        {s.label}
                    </Text>
                    <LinearProgressIndicator
                        progress={s.ratio}
                        color={stageColour(s.key)}
                        trackColor={c.sunken}
                        modifiers={[fillMaxWidth(0.55), height(6)]}
                    />
                    <Text
                        color={c.text}
                        maxLines={1}
                        style={{
                            typography: 'labelMedium',
                            fontWeight: 'bold',
                            textAlign: 'end',
                        }}
                        modifiers={[width(52)]}
                    >
                        {s.value}
                    </Text>
                    <Text
                        color={c.muted}
                        maxLines={1}
                        style={{ typography: 'labelSmall', textAlign: 'end' }}
                        modifiers={[width(36)]}
                    >
                        {s.pct}
                    </Text>
                </Row>
            ))}
            <Spacer modifiers={[height(4)]} />
            <Text
                color={c.muted}
                maxLines={1}
                style={{ typography: 'labelSmall' }}
            >
                {props.updated}
            </Text>
        </Shell>
    );
};

export default createWidget(
    'MessoraCampaign',
    MessoraCampaign,
    initialCampaign,
);
