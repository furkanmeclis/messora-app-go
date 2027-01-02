import {
    Banknote,
    CalendarDays,
    Clock,
    CreditCard,
    LifeBuoy,
    PackageOpen,
    Package,
    ShoppingBag,
    Tag,
    Truck,
    Warehouse,
    type LucideIcon,
} from 'lucide-react-native';

import type { OraHue } from '@/features/assistant/look';

import type { Review } from './logic';

/** A topic's icon and colour; one this version does not know is a tag. */
const TOPICS: Record<Review['topic'], [LucideIcon, OraHue]> = {
    price: [Banknote, 'pink'],
    product: [Package, 'violet'],
    stock: [Warehouse, 'blue'],
    delivery: [Truck, 'teal'],
    order: [ShoppingBag, 'indigo'],
    return: [PackageOpen, 'orange'],
    payment: [CreditCard, 'green'],
    appointment: [CalendarDays, 'cyan'],
    hours: [Clock, 'orange'],
    support: [LifeBuoy, 'blue'],
    other: [Tag, 'grey'],
};
export function topicLook(topic: Review['topic']) {
    const [icon, hue] = TOPICS[topic] ?? TOPICS.other;
    return { icon, hue };
}
