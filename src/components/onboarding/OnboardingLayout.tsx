import { ReactNode } from 'react';

interface OnboardingLayoutProps {
    children: ReactNode;
}

export function OnboardingLayout({ children }: OnboardingLayoutProps) {
    return (
        <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center p-6 animate-fade-in">
            <div className="w-full max-w-3xl space-y-8">
                {children}
            </div>
        </div>
    );
}
