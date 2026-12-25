import { getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';

/**
 * An extension's privacy declaration in full: Messora's role, the data
 * flows, what Messora keeps, what is never done, the company's
 * responsibility and whether a sub-processor is involved. The page shows
 * its own; a package page also each member's (spec §3.4).
 */
export async function PrivacyBody({
    privacy: p,
}: {
    privacy: Schemas['ExtensionPrivacy'];
}) {
    const t = await getT();
    return (
        <>
            <Section title={t('market.privacy.role')}>
                <p>{p.role}</p>
            </Section>
            <Section title={t('market.privacy.flows')}>
                {p.flows.length === 0 ? (
                    <p>{t('market.privacy.noFlows')}</p>
                ) : (
                    <ul className="list-disc space-y-1 pl-5">
                        {p.flows.map((f) => (
                            <li key={f.id}>
                                {f.purpose}{' '}
                                {(f.destination || f.optional) && (
                                    <span className="text-muted-foreground">
                                        (
                                        {[
                                            f.destination,
                                            f.optional &&
                                                t('market.privacy.optional'),
                                        ]
                                            .filter(Boolean)
                                            .join(', ')}
                                        )
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </Section>
            {p.stored.length > 0 && (
                <Section title={t('market.privacy.stored')}>
                    <ul className="list-disc space-y-1 pl-5">
                        {p.stored.map((s, i) => (
                            <li key={i}>
                                {s.purpose ?? s.data.join(', ')}{' '}
                                <span className="text-muted-foreground">
                                    (
                                    {t(
                                        `market.privacy.forms.${s.form}` as MessageKey,
                                    )}
                                    ,{' '}
                                    {t(
                                        `market.privacy.retention.${s.retention}` as MessageKey,
                                    )}
                                    )
                                </span>
                            </li>
                        ))}
                    </ul>
                </Section>
            )}
            {p.not_done.length > 0 && (
                <Section title={t('market.privacy.notDone')}>
                    <ul className="list-disc space-y-1 pl-5">
                        {p.not_done.map((n, i) => (
                            <li key={i}>{n}</li>
                        ))}
                    </ul>
                </Section>
            )}
            <Section title={t('market.privacy.responsibility')}>
                <p>{p.responsibility}</p>
            </Section>
            <p className="text-muted-foreground">
                {p.subprocessor
                    ? t('market.privacy.subprocessor')
                    : t('market.privacy.noSubprocessor')}
            </p>
        </>
    );
}

function Section({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        <div className="space-y-1">
            <p className="font-medium">{title}</p>
            {children}
        </div>
    );
}
