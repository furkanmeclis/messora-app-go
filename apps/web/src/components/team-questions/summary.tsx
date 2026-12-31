import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';

const DAYS = 30;

/** What the AI asked the team, for owners, admins and managers. No names. */
export async function TeamQuestionSummary() {
    const s = await api<Schemas['TeamQuestionSummary']>(
        `/team-questions/summary?days=${DAYS}`,
    ).then(
        (r) => r.data,
        () => null,
    );
    if (!s?.team) return null;
    const t = await getT();
    const team = s.team;
    const time = `${Math.floor(team.answer_seconds / 60)}:${String(Math.round(team.answer_seconds) % 60).padStart(2, '0')}`;
    const figures = [
        ['asked', team.asked],
        ['answered', team.answered],
        ['expired', team.expired],
        ['time', team.answered > 0 ? time : '–'],
        ['saved', team.saved],
        ['mine', s.mine.answered],
    ] as const;
    return (
        <section className="mt-8 space-y-3" data-testid="team-question-summary">
            <div>
                <h2 className="font-semibold">
                    {t('teamQuestions.summary.title')}
                </h2>
                <p className="text-sm text-muted-foreground">
                    {t('teamQuestions.summary.hint', { days: DAYS })}
                </p>
            </div>
            {team.asked === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('teamQuestions.summary.empty')}
                </p>
            ) : (
                <>
                    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                        {figures.map(([k, v]) => (
                            <div key={k} className="rounded-xl border p-3">
                                <dt className="text-xs text-muted-foreground">
                                    {t(`teamQuestions.summary.${k}`)}
                                </dt>
                                <dd className="text-lg font-semibold tabular-nums">
                                    {v}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    <div className="grid gap-4 text-sm sm:grid-cols-2">
                        <Ranking
                            title={t('teamQuestions.summary.topics')}
                            rows={s.topics.map((x) => [
                                x.topic.replaceAll('_', ' '),
                                x.asked,
                            ])}
                        />
                        <Ranking
                            title={t('teamQuestions.summary.hours')}
                            rows={[...s.hours]
                                .sort((a, b) => b.asked - a.asked)
                                .slice(0, 5)
                                .map((x) => [
                                    `${String(x.hour).padStart(2, '0')}:00`,
                                    x.asked,
                                ])}
                        />
                    </div>
                </>
            )}
        </section>
    );
}

function Ranking({ title, rows }: { title: string; rows: [string, number][] }) {
    if (rows.length === 0) return null;
    return (
        <div>
            <h3 className="mb-1 font-medium">{title}</h3>
            <ol className="space-y-1">
                {rows.map(([name, n]) => (
                    <li key={name} className="flex justify-between gap-4">
                        <span className="truncate">{name}</span>
                        <span className="tabular-nums">{n}</span>
                    </li>
                ))}
            </ol>
        </div>
    );
}
