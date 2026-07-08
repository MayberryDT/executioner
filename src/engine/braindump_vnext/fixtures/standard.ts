import { BackendResponse } from '../adapters/proposalAdapter';
import { EngineInput } from '../types';

export const FIXTURE_STANDARD_INPUT: EngineInput = {
    brain_dump_text: 'Draft the brief, then send it to Alex. Also gym on Tuesday.',
    buckets: [{ id: 'b1', name: 'Work' }, { id: 'b2', name: 'Personal' }],
    playbooks: [{
        id: 'p1',
        title: 'Work Planning Rules',
        scope: 'global',
        bucket: null,
        content: 'Prefer smaller execution blocks when possible.',
    }],
    constraints: [{ date: '2025-01-01', capacity_percent: 50 }],
    existing_schedule: [{
        id: 'o-existing',
        title: 'Existing morning task',
        date: '2025-01-01',
        size: 25,
        status: 'active',
        bucket: 'Work',
    }],
    history: {
        outcomes: [{
            id: 'h1',
            title: 'Old abandoned brief',
            bucket: 'Work',
            status: 'abandoned',
            size: 'M',
            checklistLength: 4,
            createdAt: '2024-12-20T00:00:00.000Z',
            executedAt: null,
        }],
    },
    today: '2025-01-01',
};

export const FIXTURE_STANDARD_BACKEND_RESPONSE: BackendResponse = {
    proposal_meta: { version: '1.0' },
    outcomes: [
        {
            title: "Draft the brief",
            bucket: "Work",
            size: 10, // S
            effort_score: 0.2,
            notes: "Prepare the draft"
        },
        {
            title: "Send brief to Alex",
            bucket: "Work",
            size: 10,
            effort_score: 0.5,
            dependency_hints: ['Draft the brief']
        },
        {
            title: "Gym",
            bucket: 'Personal',
            size: 25,
            type: null, // Single
            // "Tuesday" implies specific date preference, backend logic usually handles "Tuesday" mapping to date
            // But here we rely on "scheduledDate" from engine? No, engine relies on date hints?
            // "Gym on Tuesday" -> Backend should likely put date: "2025-01-07" (next Tuesday)
            // Let's assume backend resolved it.
            // But wait, the fixture input doesn't use backend logic. I am mocking the response.
            // So I must provide what the backend *would* provide.
        }
    ],
    constraints: [],
    debug: {
        raw_proposal_count: 3
    }
};

export const FIXTURE_DAILY_BACKEND_RESPONSE: BackendResponse = {
    proposal_meta: { version: '1.0' },
    outcomes: [
        {
            title: "Daily Standup",
            bucket: "Work",
            size: 5,
            type: "daily",
            effort_score: 0.1
        }
    ],
    constraints: [],
    debug: {}
};
