import { permanentRedirect } from 'next/navigation';

/** Moved under Platform settings (Phase 18 P2). */
export default function Moved() {
    permanentRedirect('/settings/tech-provider');
}
