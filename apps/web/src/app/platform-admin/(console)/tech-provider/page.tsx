import { permanentRedirect } from 'next/navigation';

/** Moved under Platform settings. */
export default function Moved() {
    permanentRedirect('/settings/tech-provider');
}
