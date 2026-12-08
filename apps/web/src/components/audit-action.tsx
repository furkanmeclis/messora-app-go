import { useLocale } from '@/i18n/client';
import { auditAction } from '@/i18n/audit-actions';

/** An audit entry's action in words, with its code as the API writes it. */
export function AuditAction({ code }: { code: string }) {
    const name = auditAction(useLocale(), code);
    return (
        <>
            {name && <span className="block text-sm">{name}</span>}
            <span className="block font-mono text-xs text-muted-foreground">
                {code}
            </span>
        </>
    );
}
