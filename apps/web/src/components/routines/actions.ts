'use server';

import { getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

type Routine = Schemas['AssistantRoutine'];
type Run = Schemas['AssistantRoutineRun'];
type Personal = Schemas['AssistantPersonal'];
type Suggestion = Schemas['AIProfileSuggestion'];

/** Calls the API and says key when it worked. */
async function call<T>(
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    key?: MessageKey,
    body?: unknown,
): Promise<ActionResult<T>> {
    const t = await getT();
    return runAction(
        () =>
            api<T>(path, {
                method,
                ...(body === undefined ? {} : { body }),
            }).then((r) => r.data),
        key && t(key),
    );
}

const at = (id: string) => `/assistant/routines/${encodeURIComponent(id)}`;

export async function addRoutineAction(
    input: Schemas['AssistantRoutineInput'],
) {
    return call<Routine>(
        '/assistant/routines',
        'POST',
        'routines.added',
        input,
    );
}

export async function updateRoutineAction(
    id: string,
    patch: Schemas['AssistantRoutinePatch'],
) {
    return call<Routine>(at(id), 'PATCH', 'routines.saved', patch);
}

export async function deleteRoutineAction(id: string) {
    return call<undefined>(at(id), 'DELETE', 'routines.deleted');
}

export async function runRoutineAction(id: string) {
    return call<Run>(`${at(id)}/runs`, 'POST', 'routines.started');
}

export async function routineRunsAction(id: string) {
    return call<Run[]>(`${at(id)}/runs`, 'GET');
}

/** One run alone: a summary comes with the summaries before it. */
export async function routineRunAction(id: string) {
    return call<Run>(
        `/assistant/routine-runs/${encodeURIComponent(id)}`,
        'GET',
    );
}

export async function setPersonalAction(
    input: Schemas['AssistantPersonalInput'],
    key: 'routines.saved' | 'routines.greeting.offDone' = 'routines.saved',
) {
    return call<Personal>('/assistant/personal', 'PUT', key, input);
}

/** Remembers a preference, or corrects one. */
export async function saveMemoryAction(id: string | null, text: string) {
    return id === null
        ? call<Schemas['AssistantMemory']>(
              '/assistant/memories',
              'POST',
              'routines.saved',
              { text },
          )
        : call<Schemas['AssistantMemory']>(
              `/assistant/memories/${encodeURIComponent(id)}`,
              'PATCH',
              'routines.saved',
              { text },
          );
}

/** Forgets one thing, or everything (null). */
export async function forgetAction(id: string | null) {
    return call<undefined>(
        `/assistant/memories${id === null ? '' : `/${encodeURIComponent(id)}`}`,
        'DELETE',
        'routines.personal.removed',
    );
}

export async function applySuggestionAction(
    id: string,
    body: Schemas['ApplyAIProfileSuggestionRequest'],
    name: string,
): Promise<ActionResult<Suggestion>> {
    const t = await getT();
    return runAction(
        () =>
            api<Suggestion>(
                `/ai/profile-suggestions/${encodeURIComponent(id)}/apply`,
                { method: 'POST', body },
            ).then((r) => r.data),
        t('routines.suggestions.applied', { name }),
    );
}

export async function decideSuggestionAction(
    id: string,
    what: 'dismiss' | 'undo',
) {
    return call<Suggestion>(
        `/ai/profile-suggestions/${encodeURIComponent(id)}/${what}`,
        'POST',
        what === 'undo'
            ? 'routines.suggestions.undone'
            : 'routines.suggestions.dismissed',
    );
}
