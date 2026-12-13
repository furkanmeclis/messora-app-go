// Lock Screen widget, iOS (WIDGETS.md §4.7): unread count only, never
// names. Vibrant rendering ignores colours, so the design leans on weight
// and the system's accessory background. Runs in the widget runtime: see
// inbox-widget.ios.tsx for the rules.
import {
    AccessoryWidgetBackground,
    Image,
    Label,
    Text,
    VStack,
    ZStack,
} from '@expo/ui/swift-ui';
import {
    containerBackground,
    font,
    frame,
    lineLimit,
    monospacedDigit,
    resizable,
    widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { initialGlance } from './initial-props';
import type { GlanceProps } from './types';

const MessoraGlance = (props: GlanceProps, env: WidgetEnvironment) => {
    'widget';
    const family = env.widgetFamily || 'accessoryCircular';
    const t = props.t;
    const mono = props.img.markMono;
    const hasData = props.state === 'ok' || props.state === 'locked';
    const count = hasData ? props.countText.unread : '–';
    // iOS 17 asks every widget root for a container background.
    const clear = containerBackground('#00000000', 'widget');

    const Mark = (p: { size: number }) =>
        mono ? (
            <Image
                uiImage={mono}
                modifiers={[
                    resizable(),
                    frame({ width: p.size, height: p.size }),
                ]}
            />
        ) : (
            <Image systemName="bubble.left.fill" size={p.size} />
        );

    if (family === 'accessoryInline')
        return (
            <Label
                title={props.inline}
                icon={<Mark size={14} />}
                modifiers={[clear, widgetURL(props.url)]}
            />
        );

    if (family === 'accessoryRectangular')
        return (
            <VStack
                alignment="leading"
                spacing={1}
                modifiers={[clear, widgetURL(props.url)]}
            >
                <Text modifiers={[font({ size: 13, weight: 'semibold' })]}>
                    {t.messora}
                </Text>
                <Text
                    modifiers={[
                        font({ size: 15, weight: 'bold' }),
                        monospacedDigit(),
                        lineLimit(1),
                    ]}
                >
                    {hasData ? t.unreadLine : t.signedOutTitle}
                </Text>
                {hasData ? (
                    <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>
                        {t.unassignedMineLine}
                    </Text>
                ) : null}
            </VStack>
        );

    return (
        <ZStack modifiers={[clear, widgetURL(props.url)]}>
            <AccessoryWidgetBackground />
            <VStack spacing={1}>
                <Mark size={14} />
                <Text
                    modifiers={[
                        font({ size: 20, weight: 'bold' }),
                        monospacedDigit(),
                        lineLimit(1),
                    ]}
                >
                    {count}
                </Text>
            </VStack>
        </ZStack>
    );
};

export default createWidget('MessoraGlance', MessoraGlance, initialGlance);
