import {
    RecordingPresets,
    requestRecordingPermissionsAsync,
    setAudioModeAsync,
    useAudioRecorder,
    useAudioRecorderState,
} from 'expo-audio';
import { Mic } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import type { OutboxMedia } from '@/outbox/outbox';
import { useToast } from '@/ui/kit';

/** Shorter recordings are dropped (a tap, not a message). */
export const MIN_VOICE_MS = 1000;
/** Dragging this far left cancels the recording. */
export const CANCEL_DX = -90;

export type VoiceState = {
    recording: boolean;
    ms: number;
    cancelling: boolean;
};

/** The file a finished recording is sent as (AAC in an MP4 container). */
export function voiceMedia(uri: string, now = Date.now()): OutboxMedia {
    return {
        uri,
        filename: `voice-${now}.m4a`,
        mimeType: 'audio/mp4',
        kind: 'audio',
    };
}

/**
 * Hold to record a voice message, release to send, slide left to cancel
 * (WhatsApp's gesture). A tap only explains it. The file is AAC (.m4a),
 * which WhatsApp accepts as audio; `onState` drives the composer's
 * recording strip.
 */
export function VoiceButton({
    onRecorded,
    onState,
}: {
    onRecorded: (media: OutboxMedia) => void;
    onState: (s: VoiceState) => void;
}) {
    const t = useT();
    const toast = useToast();
    const haptics = useHaptics();
    const { colors } = useTheme();
    const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
    const status = useAudioRecorderState(recorder, 250);
    const [cancelling, setCancelling] = useState(false);

    useEffect(() => {
        onState({
            recording: status.isRecording,
            ms: status.durationMillis,
            cancelling,
        });
    }, [status.isRecording, status.durationMillis, cancelling, onState]);

    const start = async () => {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) {
            toast.show(t('inbox.voice.permission'), 'error');
            if (!perm.canAskAgain) void Linking.openSettings();
            return;
        }
        try {
            await setAudioModeAsync({
                allowsRecording: true,
                playsInSilentMode: true,
            });
            await recorder.prepareToRecordAsync();
            recorder.record();
            setCancelling(false);
            haptics.tap();
        } catch {
            toast.show(t('inbox.voice.failed'), 'error');
        }
    };

    const stop = async (cancelled: boolean) => {
        const ms = recorder.currentTime * 1000;
        try {
            await recorder.stop();
        } catch {
            // Already stopped.
        }
        await setAudioModeAsync({ allowsRecording: false }).catch(
            () => undefined,
        );
        setCancelling(false);
        onState({ recording: false, ms: 0, cancelling: false });
        if (cancelled) {
            haptics.warning();
            toast.show(t('inbox.voice.cancelled'), 'info');
            return;
        }
        if (ms < MIN_VOICE_MS || !recorder.uri) {
            toast.show(t('inbox.voice.tooShort'), 'info');
            return;
        }
        onRecorded(voiceMedia(recorder.uri));
    };

    const hold = Gesture.Pan()
        .activateAfterLongPress(150)
        .onStart(() => {
            void start();
        })
        .onUpdate((e) => {
            const next = e.translationX < CANCEL_DX;
            if (next !== cancelling) {
                setCancelling(next);
                haptics.selection();
            }
        })
        .onFinalize((e) => {
            void stop(e.translationX < CANCEL_DX);
        })
        .runOnJS(true);
    const tap = Gesture.Tap()
        .onEnd(() => toast.show(t('inbox.voice.hold'), 'info'))
        .runOnJS(true);

    return (
        <GestureDetector gesture={Gesture.Exclusive(hold, tap)}>
            <View
                testID="composer-voice"
                accessible
                role="button"
                accessibilityLabel={t('inbox.voice.hold')}
                style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: status.isRecording
                        ? colors.danger
                        : colors.primary,
                    transform: [{ scale: status.isRecording ? 1.25 : 1 }],
                }}
            >
                <Mic color={colors.onPrimary} size={20} />
            </View>
        </GestureDetector>
    );
}
