import { useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { Invitation } from './invitation';
import type { Form } from './logic';

/**
 * Where the feedback engine and the assistant's chat meet (docs/SUPPORT.md
 * "In the assistant's chat"): the chat says that it finished a piece of work
 * and shows the card under its last answer; whether there is an invitation,
 * and which, stays with the engine. No model is asked.
 */
export type Offer = { form: Form; onAnswer: () => void; onLater: () => void };

let current: Offer | null = null;
const watchers = new Set<() => void>();
let ask: (() => void) | null = null;

/** The engine: what to do when the assistant finished something. */
export function onAssistantWork(fn: () => void): () => void {
    ask = fn;
    return () => {
        if (ask === fn) ask = null;
    };
}

/** The chat: the assistant has just finished something. */
export const assistantWorked = () => ask?.();

/** The engine: the card the open chat shows, or none. */
export function offerInChat(offer: Offer | null) {
    if (current === offer) return;
    current = offer;
    watchers.forEach((w) => w());
}

/** The card under the last answer, while there is one. */
export function FeedbackInChat() {
    const offer = useSyncExternalStore(
        (w) => {
            watchers.add(w);
            return () => watchers.delete(w);
        },
        () => current,
    );
    return offer ? (
        <View style={{ paddingTop: 16 }}>
            <Invitation {...offer} />
        </View>
    ) : null;
}
