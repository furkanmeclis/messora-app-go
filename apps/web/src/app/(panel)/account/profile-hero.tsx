import { Crown, BriefcaseBusiness, Headset, ShieldCheck } from 'lucide-react';
import { getT } from '@/i18n/server';
import { formatDate, type DisplayPrefs } from '@/lib/format';
import type { User } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { roleLabel } from '@/i18n/roles';

const ROLE_ICON = {
    owner: Crown,
    admin: ShieldCheck,
    manager: BriefcaseBusiness,
    agent: Headset,
} as const;

function initials(name: string) {
    return name
        .split(/\s+/)
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toLocaleUpperCase('tr');
}

/** Who the account belongs to, at the top of the profile page. */
export async function ProfileHero({
    user,
    prefs,
}: {
    user: User;
    prefs: DisplayPrefs;
}) {
    const t = await getT();
    const RoleIcon =
        ROLE_ICON[user.role.key as keyof typeof ROLE_ICON] ?? ShieldCheck;
    return (
        <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-xs sm:flex-row sm:items-center">
            <div className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xl font-semibold text-primary">
                {initials(user.name)}
            </div>
            <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-semibold tracking-tight">
                    {user.name}
                </h2>
                <p className="truncate text-sm text-muted-foreground">
                    {user.email}
                </p>
            </div>
            <dl className="grid gap-1 text-sm sm:text-right">
                <div>
                    <dt className="sr-only">{t('account.profile.role')}</dt>
                    <dd>
                        <Badge variant="secondary" className="gap-1.5">
                            <RoleIcon className="size-3.5" />
                            {roleLabel(t, user.role)}
                        </Badge>
                    </dd>
                </div>
                <dd className="text-xs text-muted-foreground">
                    {t('account.profile.memberSince', {
                        date: formatDate(user.created_at, prefs),
                    })}
                </dd>
            </dl>
        </section>
    );
}
