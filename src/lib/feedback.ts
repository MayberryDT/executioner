
import { v4 as uuidv4 } from 'uuid';

const SESSION_KEY = 'executioner_session_id';

export function getSessionId(): string {
    let sessionId = localStorage.getItem(SESSION_KEY);
    if (!sessionId) {
        sessionId = uuidv4();
        localStorage.setItem(SESSION_KEY, sessionId);
    }
    return sessionId;
}

export function getClientContext() {
    return {
        url: window.location.href,
        path: window.location.pathname,
        timestamp: new Date().toISOString(),
        userAgent: navigator.userAgent,
        screen: {
            width: window.screen.width,
            height: window.screen.height,
        },
        sessionId: getSessionId(),
        language: navigator.language,
        referrer: document.referrer,
    };
}
