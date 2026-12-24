/** The window event that opens the assistant (top bar, ⌘K). */
export const OPEN_EVENT = 'messora:assistant-open';

export type OpenDetail = { prompt?: string; toggle?: boolean };

const send = (detail: OpenDetail) =>
    window.dispatchEvent(new CustomEvent<OpenDetail>(OPEN_EVENT, { detail }));

/** Opens the assistant's side panel, optionally with a first question. On
 * the assistant's own page the question is asked there. */
export const openAssistant = (prompt?: string) => send({ prompt });

/** Opens the side panel, or closes it (the top bar's button). */
export const toggleAssistant = () => send({ toggle: true });
