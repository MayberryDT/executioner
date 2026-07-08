type ErrorWithContext = {
    message?: string;
    context?: Response;
};

const STATUS_MESSAGES: Record<number, string> = {
    401: 'Your session expired. Sign in again and retry the dump.',
    402: 'The AI service has no available credits. Try again after credits are restored.',
    429: 'The AI service is rate limited. Wait a moment and retry.',
    500: 'The dump processor failed on the server. Retry once, then report the issue if it continues.',
    502: 'The dump processor failed on the server. Retry once, then report the issue if it continues.',
};

function sanitizeServerMessage(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/api[_ -]?key|secret|token|bearer/i.test(trimmed)) return null;
    if (/^ai_[a-z_]+$/.test(trimmed)) return null;
    return trimmed.slice(0, 220);
}

export async function getBrainDumpFunctionErrorMessage(error: unknown): Promise<string> {
    const typed = error as ErrorWithContext;
    const context = typed?.context;

    if (context instanceof Response) {
        const statusMessage = STATUS_MESSAGES[context.status];
        try {
            const body = await context.clone().json();
            const bodyMessage = sanitizeServerMessage(body?.message ?? body?.error);
            if (bodyMessage) {
                return bodyMessage;
            }
        } catch {
            const text = await context.clone().text().catch(() => '');
            const textMessage = sanitizeServerMessage(text);
            if (textMessage) {
                return textMessage;
            }
        }

        if (statusMessage) {
            return statusMessage;
        }
    }

    const fallback = sanitizeServerMessage(typed?.message);
    return fallback ?? 'The dump processor failed. Retry once, then report the issue if it continues.';
}
