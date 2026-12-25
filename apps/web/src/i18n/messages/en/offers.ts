const offers = {
    title: 'Offers',
    description:
        'Time-limited offers your campaigns promote. Limited-time offer templates count down to the end on WhatsApp.',
    nav: {
        label: 'Templates and offers',
        templates: 'Templates',
        offers: 'Offers',
    },
    new: 'New offer',
    edit: 'Edit offer',
    create: 'Create offer',
    dialogHint:
        'Campaigns linked to the offer take its end, coupon and image; they stop when it ends.',
    status: 'Status',
    statuses: {
        draft: 'Draft',
        scheduled: 'Scheduled',
        active: 'Active',
        expired: 'Ended',
    },
    fields: {
        title: 'Title',
        discount: 'Discount',
        discountPlaceholder: '25% off',
        coupon: 'Coupon code',
        starts: 'Starts',
        ends: 'Ends',
        product: 'Product or service',
        description: 'Description',
        image: 'Image (https)',
        cta: 'Offer page',
        template: 'Template',
    },
    noTemplate: 'No template',
    ltoTag: 'countdown',
    publish: 'Publish (active between start and end)',
    preview: 'Preview',
    ltoNote:
        'Limited-time offer template: WhatsApp shows the countdown to the end and the coupon. WhatsApp Web and desktop show that the offer is not supported there.',
    fallbackNote:
        "Only limited-time offer templates show WhatsApp's countdown. With a normal marketing template, the offer's image fills an empty image header and the placeholders {{offer_title}}, {{offer_discount}}, {{offer_coupon}}, {{offer_ends}} and {{offer_url}} carry the rest.",
    empty: 'No offers yet',
    emptyHint:
        'Create an offer, link it to a campaign and it stops the campaign when it ends.',
    editLabel: 'Edit {title}',
    endLabel: 'End {title} now',
    deleteLabel: 'Delete {title}',
    deleteTitle: 'Delete {title}?',
    deleteBody:
        'Campaigns that used it keep their own values; nothing is sent again.',
    created: 'Offer created.',
    saved: 'Offer saved.',
    ended: 'Offer ended; campaigns using it are paused.',
    deleted: 'Offer deleted.',
    approval: {
        label: 'Meta approval',
        none: 'No template',
    },
    startCampaign: 'Start a campaign',
    startCampaignLabel: 'Start a campaign with {title}',
    guide: {
        title: 'New offer',
        description:
            'One screen: describe the offer, check the WhatsApp preview and submit. Messora creates the offer and its WhatsApp template together.',
        back: 'Offers',
        offer: 'The offer',
        offerHint: 'What customers see above the countdown, and until when.',
        headline: 'Offer title',
        headlineHint:
            'Shown in bold above the countdown, e.g. "Winter sale" or "25% off today".',
        ends: 'Ends',
        endsHint:
            'WhatsApp counts down to this; campaigns pause when it passes.',
        presets: {
            tonight: 'Tonight',
            days3: 'In 3 days',
            week: 'In a week',
            weeks2: 'In 2 weeks',
        },
        buttons: 'Coupon and link',
        buttonsHint:
            'The coupon becomes the "Copy code" button; the link the website button.',
        coupon: 'Coupon code (optional)',
        couponHint: 'Customers copy it with one tap.',
        recent: 'Recently used',
        useCode: 'Use {code}',
        url: 'Website link',
        buttonText: 'Button text',
        defaultButton: 'Visit website',
        message: 'Message',
        messageHint: 'The text of the WhatsApp message.',
        modes: {
            new: 'Write a new message',
            newHint:
                'Messora creates the template and sends it to Meta for approval.',
            reuse: 'Use an approved template',
            reuseHint: 'No review needed: start a campaign right away.',
        },
        template: 'Approved template',
        image: 'Image (optional)',
        imageHint: 'Shown at the top of the message.',
        removeImage: 'Remove image',
        body: 'Message text',
        defaultBody:
            'Good news! Our offer is on for a limited time. Use the code below at checkout before the countdown ends.',
        bodyHint:
            'Add {{1}} for a value filled per customer (for example their first name) and give an example.',
        example: 'Example for {{{n}}}',
        advanced: 'Advanced options',
        advancedHint: 'Template name, language, start time, labels and draft.',
        account: 'WhatsApp account',
        name: 'Template name',
        namePlaceholder: 'Made from the title: {name}',
        language: 'Template language',
        starts: 'Starts',
        textHeader: 'Text header instead of an image',
        headerText: 'Header text',
        draft: 'Save as a draft (not active yet)',
        fromBuilder:
            'Making an offer? The offer screen creates the offer and this template together, with the coupon and end date filled in.',
        openGuide: 'Open the offer screen',
        builder:
            'Need other buttons or a carousel? Open the full template builder.',
        preview: 'WhatsApp preview',
        previewHint:
            'Updates as you type. The countdown starts when the message arrives.',
        category: 'Marketing template · limited-time offer',
        create: 'Create offer',
        confirmTitle: 'Submit the template to Meta?',
        confirmBody:
            'Meta reviews new templates, usually within 30 minutes and at most 48 hours. The offer is saved now; you can start a campaign as soon as the template is approved.',
        confirm: 'Submit',
        fix: 'Check the highlighted fields.',
        done: {
            title: 'Offer created',
            pending:
                'The template is in review at Meta (usually 30 minutes to 48 hours). Campaigns can use it once it is approved.',
            approved: 'The template is approved: you can start a campaign now.',
            rejected: 'Meta rejected the template: {reason}',
            rejectedNoReason: 'Meta rejected the template.',
            check: 'Check the status again',
            startDisabled: 'Available once Meta approves the template.',
            another: 'Create another offer',
            list: 'Go to offers',
        },
        problems: {
            title: 'Give the offer a title.',
            titleLong:
                'At most 16 characters (WhatsApp’s limit for the offer title).',
            ends: 'The offer must end in the future, after it starts.',
            couponLong: 'At most 15 characters for a limited-time offer.',
            url: 'Enter a full web address (https://…).',
            body: 'Write the message.',
            bodyLong: 'At most 600 characters.',
            bodyEdges:
                'The text cannot start or end with a variable: write something before and after it.',
            example: 'Give an example: Meta reviews the message with it.',
            button: 'Button text is required (at most 25 characters).',
            image: 'Choose an image, or remove the image header.',
            headerText:
                'Header text is required (at most 60 characters, no variables).',
            template: 'Choose a template.',
            account: 'Choose the WhatsApp account.',
        },
    },
    campaign: {
        label: 'Offer',
        none: 'No offer',
        hint: 'Linked offers fill the countdown end, coupon and image, and pause the campaign when they end.',
        ended: 'This offer has ended; the campaign cannot start with it.',
    },
};
export default offers;
