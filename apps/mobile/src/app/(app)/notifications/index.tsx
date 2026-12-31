import { NotificationCenter } from '@/features/notifications/center';

/** Notifications over the tabs: from the inbox's bell and from links. */
export default function NotificationsRoute() {
    return <NotificationCenter pushed />;
}
