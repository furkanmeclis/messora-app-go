/** Reviews of the team's answers (docs/ANSWER_REVIEWS.md). */
const answerReviews = {
    title: 'Answer reviews',
    description:
        'Suggestions on single answers to customers, each with its reason. No score and no comparison of people.',
    off: 'Answers are not reviewed in this workspace.',
    offKept:
        'Answers are not reviewed any more. Your earlier reviews stay here until they are deleted.',
    view: {
        label: 'View',
        mine: 'My reviews',
        topics: 'Topics',
        objections: 'Objections',
        settings: 'Settings',
    },
    mine: {
        empty: 'No reviews yet',
        emptyHint:
            'A review appears here some time after you have answered a customer. You read it before anybody else.',
        new: 'New',
        copy: 'Download my data',
        more: 'Show more',
    },
    topic: {
        price: 'Price',
        product: 'Product',
        stock: 'Stock',
        delivery: 'Delivery',
        order: 'Order',
        return: 'Return',
        payment: 'Payment',
        appointment: 'Appointment',
        hours: 'Opening hours',
        support: 'Support',
        other: 'Other',
    },
    helped: {
        label: 'The customer’s question',
        yes: 'Answered',
        partly: 'Partly answered',
        no: 'Not answered',
        unknown: 'Unknown',
    },
    tone: {
        label: 'Tone',
        fits: 'Fits',
        adjust: 'Can be clearer',
        unknown: 'Unknown',
    },
    facts: {
        label: 'Knowledge base',
        agrees: 'Agrees',
        contradicts: 'Contradicts',
        unknown: 'Unknown',
        none: 'There is no source to compare it with, so nothing is said about it.',
        sources: 'Source: {titles}',
    },
    answer: 'Your answer',
    theirAnswer: 'The answer',
    suggestion: 'Suggestion',
    open: 'Open the conversation',
    hidden: 'You can no longer see this conversation.',
    objection: {
        action: 'I disagree',
        title: 'Why do you disagree?',
        hint: 'A person reads your reason and this review, and decides. If they agree with you, the review is removed.',
        reason: 'Your reason',
        send: 'Send',
        sent: 'Sent. A person decides.',
        waiting: 'You disagreed. A person decides.',
        yours: 'Your reason: {text}',
        kept: 'The review stays: {note}',
    },
    topics: {
        empty: 'No topic yet',
        emptyHint:
            'A topic appears when at least three conversations of the last 30 days have the same thing in common and their writers have read the reviews.',
        off: 'Topics are off. An owner or admin can switch them on in the settings.',
        incomplete: '{topic}: a part of the question stays open',
        contradicts: '{topic}: answers contradict the knowledge base',
        wording: '{topic}: the wording can be clearer',
        count: '{count} conversation|{count} conversations',
        look: 'Look at these conversations:',
        privacy:
            'This is about topics. It does not say whose answers they are.',
    },
    objections: {
        empty: 'No objection waits',
        emptyHint: 'When a member disagrees with a review, you decide here.',
        reason: 'Why they disagree',
        accept: 'Agree and remove the review',
        refuse: 'Keep the review',
        why: 'Why does the review stay?',
        note: 'Your reason',
        noteHint: 'The member reads it.',
        accepted: 'The review was removed.',
        refused: 'The review stays. The member reads your reason.',
    },
    settings: {
        enabled: 'Review the team’s answers',
        enabledHint:
            'Off by default. When you switch it on, everybody in the team is told. Earlier answers are never reviewed.',
        managers: 'Show managers topics',
        managersHint:
            'A second step. Managers see topics, not people, and only from reviews their writers have read. It applies to answers from now on.',
        legal: 'Reviewing employees’ work can have legal duties of its own, such as informing them or asking their representatives. The text below is a draft. Get legal advice before you switch this on.',
        unavailable: 'Messora has not made the answer reviews available yet.',
        region: 'In your region Messora has to allow this for your company first. Write to support.',
        credits:
            'Reviews use AI credits: at most 10 answers per person and 200 per company a day.',
        confirmOn: 'Switch on and tell the team?',
        confirmManagers: 'Show managers topics and tell the team?',
        confirm: 'Switch on',
        on: 'Switched on. The team was told.',
        saved: 'Saved.',
    },
    about: {
        title: 'What is reviewed, why and for how long',
        purpose: 'Purpose: to make answers to customers better.',
        scope: 'Scope: single text answers that members write to customers after the reviews were switched on. The AI looks at whether the question was answered, whether the tone fits and whether the answer contradicts the approved knowledge base.',
        never: 'Never: scores, stars, ranks, comparison of people, conclusions about mood or character, automatic warnings or sanctions.',
        private:
            'Who sees it: only the writer. If you disagree with a review, the people who decide see that one.',
        managers:
            'Who sees it: the writer first. After that managers see a summary by topic without names.',
        keep: 'Kept for {days} days, then deleted. Reviews also go with the customer, the conversation, your membership or the company.',
        rights: 'Your rights: you read every review first, can disagree with it and download all of yours. A person decides on what you disagree with.',
        since: 'On since {date}.',
    },
};

export default answerReviews;
