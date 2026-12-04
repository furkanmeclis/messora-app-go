import { Gift, Send } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { OfferImage } from '@/features/offers/parts';
import { useI18n } from '@/i18n/i18n';
import {
    Notice,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    StateView,
    systemType,
} from '@/ui/kit';

import { useOffers } from './api';
import { chatPalette } from './chat/palette';
import { Wallpaper } from './chat/wallpaper';
import { ImageMedia, libraryAssetUrl, useAuthHeaders } from './media';
import { offerReply, offerText } from './offer';
import { WaText } from './wa-text';

type Offer = Schemas['Offer'];

/**
 * Sends an offer: the running offers with their pictures, then the chosen
 * one as the customer will get it, with the button that sends it. With the
 * 24-hour window closed the offer's template is opened instead.
 */
export function OfferPicker({
    picked,
    onPicked,
    windowOpen,
    onSend,
    onTemplate,
}: {
    picked: Offer | null;
    onPicked: (o: Offer | null) => void;
    windowOpen: boolean;
    onSend: (body: Record<string, unknown>, preview: string) => void;
    onTemplate: (templateId: string) => void;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const offers = useOffers(true);
    const [noTemplate, setNoTemplate] = useState(false);
    if (picked)
        return (
            <OfferPreview
                offer={picked}
                onSend={() => {
                    const r = offerReply(picked);
                    onSend(r.body, r.preview);
                }}
            />
        );
    if (offers.isError && !offers.data)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, offers.error)}
                onRetry={() => void offers.refetch()}
            />
        );
    if (offers.isPending) return <StateView kind="loading" />;
    if (!offers.data?.length)
        return (
            <StateView
                kind="empty"
                icon={Gift}
                title={t('inbox.actions.offerNone')}
            />
        );
    return (
        <View style={{ gap: spacing.md }}>
            {noTemplate ? (
                <Notice
                    tone="warning"
                    title={t('inbox.actions.offerNoTemplate')}
                />
            ) : !windowOpen ? (
                <SheetText kind="note">
                    {t('inbox.actions.offerTemplate')}
                </SheetText>
            ) : null}
            <SheetSection>
                {offers.data.map((o) => (
                    <SheetRow
                        key={o.id}
                        testID={`offer-${o.id}`}
                        title={o.title}
                        subtitle={[o.discount_text, o.product]
                            .filter(Boolean)
                            .join(' · ')}
                        leading={
                            <OfferImage
                                assetId={o.image_asset_id}
                                url={o.image_url}
                                size={44}
                            />
                        }
                        chevron
                        onPress={() => {
                            if (windowOpen) onPicked(o);
                            else if (o.template_id) onTemplate(o.template_id);
                            else setNoTemplate(true);
                        }}
                    />
                ))}
            </SheetSection>
        </View>
    );
}

function OfferPreview({ offer, onSend }: { offer: Offer; onSend: () => void }) {
    const { t } = useI18n();
    const { colors, scheme, spacing } = useTheme();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const palette = chatPalette(scheme, colors);
    return (
        <View style={{ gap: spacing.md }}>
            <View
                testID="offer-preview"
                accessibilityLabel={t('inbox.picker.previewTitle')}
                style={{
                    borderRadius: 14,
                    overflow: 'hidden',
                    padding: 14,
                    paddingLeft: 36,
                }}
            >
                <Wallpaper color={palette.wallpaper} ink={palette.pattern} />
                <View
                    style={{
                        alignSelf: 'flex-end',
                        maxWidth: 266,
                        backgroundColor: palette.outBubble,
                        borderRadius: 12,
                        borderTopRightRadius: 0,
                        padding: 3,
                        gap: 4,
                    }}
                >
                    {offer.image_asset_id ? (
                        <ImageMedia
                            uri={libraryAssetUrl(ws, offer.image_asset_id)}
                            ws={ws}
                            headers={headers}
                            label={offer.title}
                            width={260}
                            radius={9}
                        />
                    ) : null}
                    <View style={{ padding: 5 }}>
                        <WaText
                            text={offerText(offer)}
                            system
                            selectable={false}
                            style={{
                                ...systemType.body,
                                color: palette.onBubble,
                            }}
                            linkColor={palette.link}
                            codeBackground={palette.quoteBg}
                        />
                    </View>
                </View>
            </View>
            <SheetButton
                testID="offer-send"
                icon={Send}
                label={t('inbox.actions.offer')}
                onPress={onSend}
            />
        </View>
    );
}
