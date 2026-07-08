type DeleteClient = {
    from: (table: string) => {
        delete: () => {
            eq: (column: string, value: string) => PromiseLike<{ error: unknown }>;
        };
    };
};

export const ACCOUNT_DATA_DELETE_ORDER = [
    'outcomes',
    'playbooks',
    'constraint_markers',
    'buckets',
] as const;

export type AccountDataDeleteTable = typeof ACCOUNT_DATA_DELETE_ORDER[number];

function formatDeleteError(table: string, error: unknown): Error {
    if (error && typeof error === 'object' && 'message' in error) {
        return new Error(`Failed to delete ${table}: ${String((error as { message: unknown }).message)}`);
    }
    return new Error(`Failed to delete ${table}`);
}

export async function deleteOwnedAccountData(client: DeleteClient, userId: string): Promise<void> {
    if (!userId) {
        throw new Error('User id is required to delete account data');
    }

    for (const table of ACCOUNT_DATA_DELETE_ORDER) {
        const { error } = await client.from(table).delete().eq('user_id', userId);
        if (error) {
            throw formatDeleteError(table, error);
        }
    }
}
