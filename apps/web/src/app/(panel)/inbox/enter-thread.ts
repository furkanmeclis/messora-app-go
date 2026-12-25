/** The conversation opened with the keyboard, and the link it was opened by. */
let opened: { id: string; from: Element } | null = null;

/**
 * Goes where the answer is written: the reply box, or with a closed window
 * the template choice; without either, the messages.
 */
export function goToReply() {
    const thread = document.getElementById('conversation-thread');
    (
        thread?.querySelector<HTMLElement>('[data-shortcut="r"]') ??
        thread?.querySelector<HTMLElement>('[data-thread-messages]')
    )?.focus({ preventScroll: true });
}

/**
 * A click on a conversation in the list. Enter takes the keyboard into the
 * conversation once it is there. The mouse, J and K (which click the link by
 * themselves) and narrow screens leave it alone.
 */
export function openedFromList(
    e: React.MouseEvent<HTMLElement>,
    id: string,
    selected: boolean,
) {
    opened = null;
    const byKeyboard = e.detail === 0 && e.nativeEvent.isTrusted;
    if (!byKeyboard || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (!window.matchMedia('(min-width: 1024px)').matches) return;
    if (selected) goToReply();
    else opened = { id, from: e.currentTarget };
}

/** The conversation is on the page now. */
export function threadShown(id: string) {
    if (opened?.id !== id) return;
    const { from } = opened;
    opened = null;
    const at = document.activeElement;
    // Not when the person went on to something else meanwhile.
    if (at && at !== document.body && at !== from) return;
    goToReply();
}
