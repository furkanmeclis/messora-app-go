import type { Messages } from '../en';
import auth from './auth';
import common from './common';
import contacts from './contacts';
import errors from './errors';
import inbox from './inbox';
import nav from './nav';
import notifications from './notifications';
import search from './search';
import settings from './settings';
import states from './states';
import welcome from './welcome';
import workspace from './workspace';

export const tr: Messages = {
    common,
    nav,
    states,
    workspace,
    welcome,
    settings,
    errors,
    auth,
    inbox,
    contacts,
    notifications,
    search,
};
