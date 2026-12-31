const departments = {
    picker: {
        label: 'Department',
        all: 'All my departments',
    },
    inbox: {
        take: 'Take',
        taken: 'The conversation is yours.',
        routing: 'Routing…',
        readOnly: 'Read-only',
    },
    status: {
        teamHint:
            'Your colleagues see it. When you come back, you are available again; a break or busy you chose stays.',
        title: 'My status',
        available: 'Available',
        busy: 'Busy',
        break: 'On a break',
        offline: 'Offline',
        breakFor: 'On a break for {minutes} min',
        backAt: 'Back at {time}',
        saved: 'Status updated.',
    },
    transfer: {
        title: 'Transfer',
        action: 'Transfer to a department',
        department: 'Department',
        person: 'Person',
        anyone: 'Anyone in the department',
        note: 'Note for the department',
        submit: 'Transfer',
        done: 'Transferred to {name}.',
        errors: {
            sameDepartment: 'The conversation is already in this department.',
            departmentArchived: 'The department is archived.',
            departmentNotFound: 'The department was not found.',
            assigneeNotMember: 'The person is not a member of that department.',
            notActive: 'The Departments extension is not active.',
            conflict: 'Someone else changed the conversation; try again.',
            generic: 'The transfer failed.',
        },
    },
};

export default departments;
