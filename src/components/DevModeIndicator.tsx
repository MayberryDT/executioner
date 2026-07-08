
import React from 'react';

export const DevModeIndicator = () => {
    const isDevNoAuth = import.meta.env.VITE_DEV_NO_AUTH === 'true';

    if (!isDevNoAuth) return null;

    return (
        <div className="fixed bottom-4 left-4 z-[9999] bg-yellow-500/90 text-black px-2 py-1 rounded-md text-xs font-bold font-mono border border-yellow-600 shadow-lg pointer-events-none select-none uppercase tracking-wider animate-pulse motion-reduce:animate-none">
            DEV MODE
        </div>
    );
};
