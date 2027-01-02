/** Questions between two members through Ora (docs/ASSISTANT.md). */
const colleagueQuestions = {
    title: 'Questions from colleagues',
    count: '{count} question from colleagues|{count} questions from colleagues',
    asks: '{name} has a question for you',
    minimize: 'Minimize',
    answer: 'Your answer',
    send: 'Send',
    sent: '{name} gets your answer.',
    dontKnow: 'I don’t know',
    suggest: 'Suggest somebody else',
    nobody: 'There is nobody else to name.',
    private:
        'Only you and {name} see the question and your answer. Share only what {name} may know.',
    about: 'About {name}',
    hidden: 'It is about a customer you may not see.',
    mine: {
        waiting: 'You asked {name}. The answer appears here.',
        answered: '{name} answered',
        unknown: '{name} does not know',
        withdrawn: 'You took your question to {name} back',
        expired: 'No answer came from {name}',
    },
    withdraw: 'Take the question back',
    suggests: '{name} suggests asking {other}.',
    withoutCustomer:
        '{name} may not see this customer: only your question goes.',
    askOther: 'Ask {name}',
    setting: {
        title: 'Questions through Ora',
        hint: 'A colleague can have Ora ask you something. Only the two of you see it.',
        label: 'Colleagues may ask me',
        saved: 'Saved.',
    },
    asksYou: 'is asking you',
    searchTeam: 'Search the team',
    yours: 'Your question',
    here: 'The answer will appear here.',
    withdrawShort: 'Withdraw',
    status: {
        waiting: 'Waiting',
        answered: 'Answered',
        unknown: 'Does not know',
        expired: 'No answer',
        withdrawn: 'Withdrawn',
    },
};

export default colleagueQuestions;
