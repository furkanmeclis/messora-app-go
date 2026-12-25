import type { SectorTexts } from '../sector-content.ts';

const texts: SectorTexts = {
    ecommerce: {
        summary:
            'Order and shipping updates, AI answers to common questions and campaigns to customers who opted in.',
        templates: {
            shipping_update: {
                name: 'shipping_update',
                title: 'Shipping update',
                body: 'Hello {{1}}, your order {{2}} has shipped. Your tracking number is {{3}}. You can send any delivery questions in this chat.',
                buttons: ['Track my parcel'],
                samples: ['Olivia', '10482', 'TR123456789'],
            },
            order_confirmation: {
                name: 'order_confirmation',
                title: 'Order confirmation',
                body: 'Thank you {{1}}, we have received your order {{2}}. Total: {{3}}. We will let you know here when it ships.',
                buttons: [],
                samples: ['Olivia', '10482', '€74.90'],
            },
            cart_reminder: {
                name: 'cart_reminder',
                title: 'Cart reminder',
                body: 'Hello {{1}}, the items in your cart are still waiting for you. Use the link below to complete your order. If you would rather not receive these messages, just reply STOP.',
                buttons: ['Back to cart', 'No more messages'],
                samples: ['Olivia'],
            },
        },
        tips: [
            {
                title: 'Shipping update and tracking questions',
                body: 'Routine shipping questions are answered before they reach the team, which handles the conversations that need a person.',
            },
            {
                title: 'Cart reminder, only to customers who opted in',
                body: "Reminders go only to customers who want them, and your number's quality is protected.",
            },
            {
                title: 'New collection campaign',
                body: "You know the campaign's cost up front and connect interested customers with an agent straight away.",
            },
        ],
    },
    retail: {
        summary:
            'Ready-for-pickup notices, instant answers to store questions and coupon campaigns to customers who opted in.',
        templates: {
            item_ready: {
                name: 'item_ready',
                title: 'Item ready for pickup',
                body: 'Hello {{1}}, the {{2}} you reserved is waiting for you at our {{3}} store. We are holding it for you until {{4}}, so drop in whenever it suits you.',
                buttons: ['Get directions'],
                samples: [
                    'Olivia',
                    'black leather bag',
                    'High Street',
                    '28 March',
                ],
            },
            seasonal_sale: {
                name: 'seasonal_sale',
                title: 'Seasonal sale',
                body: 'Hello {{1}}, the seasonal sale has started at our {{2}} store. Use the coupon code below at the till for an extra discount. Reply STOP if you would rather not receive messages.',
                buttons: ['Copy code', 'See the offer'],
                samples: ['Olivia', 'High Street'],
            },
        },
        tips: [
            {
                title: 'Reserved item is ready',
                body: 'Customers hear about their item on time, and reserved items are not forgotten on the shelf.',
            },
            {
                title: 'Store information questions',
                body: 'Common questions are answered without a wait, and the team handles only the conversations that need it.',
            },
            {
                title: 'Sale announcement by city',
                body: 'The announcement reaches only customers who agreed, and you see in figures which city responded.',
            },
        ],
    },
    health: {
        summary:
            'Appointment reminders and confirmations, a first answer to after-hours questions and rules that respect health data.',
        templates: {
            appointment_reminder: {
                name: 'appointment_reminder',
                title: 'Appointment reminder',
                body: 'Hello {{1}}, you have an appointment on {{2}} at {{3}} at our {{4}} branch. Please let us know below whether you can attend.',
                buttons: ["I'll be there", 'I want to reschedule'],
                samples: ['Olivia', '25 March', '2:30 PM', 'High Street'],
            },
            appointment_booked: {
                name: 'appointment_booked',
                title: 'Appointment booked',
                body: 'Dear {{1}}, your appointment is booked: {{2}} at {{3}}. Address: {{4}}. Reply to this message if you need to change it.',
                buttons: [],
                samples: [
                    'Olivia Smith',
                    '25 March',
                    '2:30 PM',
                    '12 High Street',
                ],
            },
        },
        tips: [
            {
                title: 'Appointment reminder and confirmation',
                body: 'The front desk deals only with patients who want a change, and calling everyone to confirm becomes less necessary.',
            },
            {
                title: 'First answer after hours',
                body: 'Patients know their message was seen, and the team starts the day with summaries and clear priorities.',
            },
            {
                title: 'First-time patient',
                body: "A new patient's basic contact details are collected without touching health data.",
            },
        ],
    },
    education: {
        summary:
            'First answers during enrolment, prospect follow-up, class reminders and consent-based messaging with parents.',
        templates: {
            class_reminder: {
                name: 'class_reminder',
                title: 'Class reminder',
                body: 'Dear {{1}}, this is a reminder about the {{2}} class on {{3}}. Time: {{4}}. We will let you know here if anything changes.',
                buttons: [],
                samples: ['Olivia Smith', 'Maths', '25 March', '2:30 PM'],
            },
            enrolment_open: {
                name: 'enrolment_open',
                title: 'Enrolment open',
                body: 'Hello {{1}}, enrolment for {{2}} is now open. Use the link below to browse our programmes and pre-register. Reply STOP if you would rather not receive messages.',
                buttons: ['Browse programmes', 'Talk to an adviser'],
                samples: ['Olivia', 'the autumn term'],
            },
        },
        tips: [
            {
                title: 'Enrolment questions',
                body: 'Admissions meets every prospect knowing what they want, with their details ready.',
            },
            {
                title: 'Class and exam reminder',
                body: 'You see which parents received the reminder and read it.',
            },
            {
                title: 'Following up quiet prospects',
                body: 'No prospect is forgotten, and follow-ups go only to those who agreed to receive messages.',
            },
        ],
    },
    travel: {
        summary:
            'Booking confirmations, pre-arrival details, first answers at night and feedback after the stay.',
        templates: {
            booking_confirmation: {
                name: 'booking_confirmation',
                title: 'Booking confirmation',
                body: 'Dear {{1}}, your booking from {{2}} to {{3}} is confirmed. Your booking number is {{4}}. Check-in time: {{5}}. We look forward to welcoming you.',
                buttons: [],
                samples: [
                    'Olivia Smith',
                    '25 March',
                    '28 March',
                    'BK-4821',
                    '2:00 PM',
                ],
            },
            arrival_details: {
                name: 'arrival_details',
                title: 'Arrival details',
                body: 'Hello {{1}}, here are the details for your arrival on {{2}}: {{3}}. You can send any questions in this chat.',
                buttons: ["I'd like a transfer", 'I have a question'],
                samples: [
                    'Olivia',
                    '25 March',
                    'check-in from 2:00 PM, free parking',
                ],
            },
            stay_feedback: {
                name: 'stay_feedback',
                title: 'Feedback after the stay',
                body: 'Hello {{1}}, thank you for staying with us at {{2}}. Would you share how it went? Reply STOP if you would rather not receive messages.',
                buttons: ['I was happy', 'I had a problem'],
                samples: ['Olivia', 'the Seaside Hotel'],
            },
        },
        tips: [
            {
                title: 'Booking confirmation and arrival details',
                body: 'Guests get what they need before arrival, and reception handles only the requests.',
            },
            {
                title: 'Late-night price and availability questions',
                body: 'Guests who write at night are not left without an answer, and sales starts the morning with what it needs for a quote.',
            },
            {
                title: 'Feedback after the stay',
                body: 'You deal quickly with guests who had a problem and keep happy guests in a separate list.',
            },
        ],
    },
    realestate: {
        summary:
            'First answers to listing enquiries, prospect qualification, viewing notices and listing announcements to buyers who opted in.',
        templates: {
            viewing_appointment: {
                name: 'viewing_appointment',
                title: 'Viewing appointment',
                body: 'Hello {{1}}, your viewing on {{2}} at {{3}} at {{4}} is booked. Your agent: {{5}}. You can send any questions in this chat.',
                buttons: ['I want to change the time'],
                samples: [
                    'Olivia',
                    '25 March',
                    '2:30 PM',
                    '8 Park Road',
                    'James Miller',
                ],
            },
            new_listings: {
                name: 'new_listings',
                title: 'New listings',
                body: 'Hello {{1}}, we have new listings in {{2}} that match what you are looking for. See the details below. Reply STOP if you would rather not receive messages.',
                buttons: ['View listings', 'Talk to an agent'],
                samples: ['Olivia', 'Riverside'],
            },
        },
        tips: [
            {
                title: 'From listing enquiry to qualified prospect',
                body: 'The agent starts every conversation knowing what the prospect is looking for.',
            },
            {
                title: 'Viewing appointment',
                body: 'Viewing details arrive in one message, and change requests reach the right agent.',
            },
            {
                title: 'New listing announcement',
                body: 'The announcement reaches only prospects who agreed and match the criteria.',
            },
        ],
    },
    services: {
        summary:
            'Appointment reminders, job-done notices, alerts for unanswered messages and a first answer to price questions.',
        templates: {
            appointment_reminder: {
                name: 'appointment_reminder',
                title: 'Appointment reminder',
                body: 'Hello {{1}}, you have an appointment tomorrow at {{2}} for {{3}}. If you cannot make it, please let us know below.',
                buttons: ['Confirm', 'I want to reschedule'],
                samples: ['Olivia', '2:30 PM', 'a haircut'],
            },
            job_done: {
                name: 'job_done',
                title: 'Job done',
                body: 'Hello {{1}}, your {{2}} is complete. Total: {{3}}. You can collect it until {{4}} today.',
                buttons: [],
                samples: ['Olivia', 'bike repair', '€45.00', '6:00 PM'],
            },
        },
        tips: [
            {
                title: 'Appointment reminder',
                body: 'Customers remember their appointment, and those who want a change reach the team directly.',
            },
            {
                title: 'Job-done notice',
                body: 'Customers do not call to ask, and the team works without interruptions.',
            },
            {
                title: 'Alert for unanswered messages',
                body: 'No customer message is left without an owner.',
            },
            {
                title: 'First answer to price questions',
                body: 'Customers get a first answer without waiting, and the team follows up with what it needs for a quote.',
            },
        ],
    },
};
export default texts;
