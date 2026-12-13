// Metro picks inbox-widget.ios.tsx or inbox-widget.android.tsx; this tells
// TypeScript what both export.
import type { Widget } from 'expo-widgets';

import type { InboxProps } from './types';

declare const MessoraInbox: Widget<InboxProps>;
export default MessoraInbox;
