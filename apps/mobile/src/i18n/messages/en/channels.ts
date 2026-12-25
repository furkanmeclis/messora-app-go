const channels = {
    title: 'Phone numbers',
    refresh: 'Refresh',
    readOnly:
        'Numbers and WhatsApp accounts are connected and changed in the web panel.',
    empty: 'No WhatsApp number is connected yet.',
    other: 'Other numbers',
    default: 'Default',
    quality: {
        label: 'Quality',
        GREEN: 'High',
        YELLOW: 'Medium',
        RED: 'Low',
        UNKNOWN: 'Unknown',
        hint: {
            YELLOW: 'Some customers blocked or reported this number lately. Send fewer and better aimed messages so it does not fall further.',
            RED: 'Many customers blocked or reported this number lately. Meta can stop its messaging limit from growing or restrict it; pause marketing for a while.',
        },
    },
    limit: 'Messaging limit',
    limitValue: '{tier} customers / 24 h',
    unlimited: 'Unlimited',
    unknown: 'Unknown',
    limitAssumed:
        'Meta has not reported the messaging limit yet. Until it does, campaigns go to at most {count} people a day.',
    throughput: 'Throughput',
    throughputValue: '{mps} msg/s',
    nameStatus: {
        PENDING_REVIEW: 'Display name in review',
        DECLINED: 'Display name rejected',
        EXPIRED: 'Display name expired',
    },
    newNameStatus: {
        PENDING_REVIEW: 'New name in review',
        DECLINED: 'New name rejected',
    },
    nameProblem: {
        pending_review:
            'Meta is still reviewing the number’s display name. Until it is approved, Meta refuses most messages, so wait with this campaign. WhatsApp Manager shows the status under Account tools, Phone numbers.',
        declined:
            'Meta has rejected the number’s display name and refuses its messages. Change the name in WhatsApp Manager under Account tools, Phone numbers.',
        expired:
            'The approval of the number’s display name has expired and Meta refuses its messages. Submit the name again in WhatsApp Manager under Account tools, Phone numbers.',
    },
    checked: 'Checked {when}',
    account: {
        reconnectOnWeb:
            'To connect it again, open Messora’s web panel on a computer: Settings › Channels.',
        disconnected: {
            partner_removed:
                'The connection was removed in the WhatsApp Business app or in Business Manager.',
            app_uninstalled:
                'Messora’s app was removed from the WhatsApp Business account.',
            offboarded:
                'WhatsApp ended this number’s connection. This can happen when the WhatsApp Business app is not opened for a long time or moves to another phone.',
            token_lost: 'Meta no longer accepts the account’s access.',
        },
        status: {
            active: 'Active',
            error: 'Error',
            disabled: 'Disabled',
            disconnected: 'Disconnected',
        },
        method: {
            own_app: 'Own Meta app',
            tech_provider: 'Through Messora',
        },
        synced: 'Synced {when}',
        never: 'Not synced yet',
        tokenExpires: 'Access token expires {when}',
        tokenNever: 'Access token does not expire',
    },
    meta: {
        says: 'Meta says: {text}',
        code: 'Code {code}',
    },
};
export default channels;
