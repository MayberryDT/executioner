import { strict as assert } from 'node:assert';
import { ACCOUNT_DATA_DELETE_ORDER, deleteOwnedAccountData } from '../src/lib/accountDataDeletion';

assert.deepEqual(
    ACCOUNT_DATA_DELETE_ORDER,
    ['outcomes', 'playbooks', 'constraint_markers', 'buckets'],
);

const calls: string[] = [];
const fakeClient = {
    from: (table: string) => ({
        delete: () => ({
            eq: async (column: string, value: string) => {
                calls.push(`${table}:${column}:${value}`);
                return { error: null };
            },
        }),
    }),
};

await deleteOwnedAccountData(fakeClient, 'user-1');
assert.deepEqual(calls, [
    'outcomes:user_id:user-1',
    'playbooks:user_id:user-1',
    'constraint_markers:user_id:user-1',
    'buckets:user_id:user-1',
]);

await assert.rejects(
    () => deleteOwnedAccountData(fakeClient, ''),
    /User id is required/,
);

console.log('account data deletion tests passed');
