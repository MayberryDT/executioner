import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useOnboarding } from '@/hooks/useOnboarding';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Check } from 'lucide-react';

const STEPS = [
    {
        title: "Before you begin",
        content: (
            <div className="space-y-4 text-center">
                <p className="text-xl text-muted-foreground italic">This system works only if you use it correctly.</p>
            </div>
        )
    },
    {
        title: "Set your context",
        content: (
            <div className="space-y-6 text-center">
                <div className="space-y-4 text-lg text-muted-foreground">
                    <p>Outcomes are sorted by context.<br />Context is defined by buckets and playbooks.</p>
                    <p>Buckets describe the areas of your life.<br />Playbooks define what matters inside each bucket.</p>
                </div>
                <div className="bg-muted/30 p-4 rounded-lg border border-border/50 text-sm space-y-2 text-left inline-block w-full max-w-md">
                    <p className="font-medium text-foreground text-center mb-4">Create buckets first. Then attach playbooks.</p>
                    <div className="grid grid-cols-[80px_1fr] gap-2">
                        <span className="opacity-70">Buckets:</span>
                        <span>Work, Health, Personal, Business</span>
                    </div>
                    <div className="grid grid-cols-[80px_1fr] gap-2">
                        <span className="opacity-70">Playbooks:</span>
                        <span>“My top priorities”, “Daily workflow”, "Long-term goals”</span>
                    </div>
                </div>
            </div>
        )
    },
    {
        title: "Playbooks are enforcement",
        content: (
            <div className="space-y-4 text-center text-lg text-muted-foreground">
                <p>Playbooks are not templates.</p>
                <p>Every time you dump your thoughts, playbooks fill in what you usually forget.</p>
                <p className="text-foreground font-medium pt-4">This prevents selective honesty.</p>
            </div>
        )
    },
    {
        title: "Dump everything",
        content: (
            <div className="space-y-4 text-center text-lg text-muted-foreground">
                <p>Write without structure. Write without judgment.</p>
                <p>Loose thoughts. Half-formed ideas. Things you keep postponing.</p>
                <p className="text-destructive/80 font-medium pt-4">Do not organize. Do not clean it up.</p>
            </div>
        )
    },
    {
        title: "System vs. Negotiation",
        content: (
            <div className="space-y-4 text-center text-lg text-muted-foreground">
                <p>The system produces a proposed result.</p>
                <p>Outcomes may be adjusted before commitment.</p>
                <p className="text-foreground font-medium text-xl pt-6">Commitment ends negotiation.</p>
            </div>
        )
    },
    {
        title: "Then execute",
        content: (
            <div className="space-y-4 text-center text-lg text-muted-foreground">
                <p>Each outcome ends one of two ways.</p>
                <p>It is executed. Or it is abandoned.</p>
                <p className="text-destructive font-medium text-xl pt-4">No outcome remains open.</p>
            </div>
        )
    }
];

export default function WelcomeView() {
    const { completeOnboarding } = useOnboarding();
    const navigate = useNavigate();
    const [step, setStep] = useState(0);

    const isLastStep = step === STEPS.length - 1;

    const handleNext = () => {
        if (isLastStep) {
            completeOnboarding();
            // We rely on OnboardingGuard to redirect, but we can also facilitate
            navigate('/', { replace: true });
        } else {
            setStep(s => s + 1);
        }
    };

    return (
        <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6">
            <div className="max-w-xl w-full space-y-12">

                {/* Progress Indicators */}
                <div className="flex justify-center gap-2">
                    {STEPS.map((_, i) => (
                        <div
                            key={i}
                            className={`h-1.5 rounded-full transition-[background-color,width] duration-300 ease-out motion-reduce:transition-none ${i === step ? 'w-8 bg-primary' : 'w-2 bg-muted'}`}
                        />
                    ))}
                </div>

                {/* Content */}
                <div key={step} className="min-h-[300px] flex flex-col items-center justify-center animate-in fade-in slide-in-from-bottom-4 duration-500 motion-reduce:animate-none motion-reduce:duration-0">
                    <h1 className="text-3xl font-bold tracking-tight mb-8 text-center">{STEPS[step].title}</h1>
                    {STEPS[step].content}
                </div>

                {/* Action */}
                <div className="flex justify-center pt-8">
                    <Button
                        size="lg"
                        onClick={handleNext}
                        className="px-8 py-6 text-lg font-semibold min-w-[200px]"
                    >
                        {isLastStep ? (
                            <>Enter System <Check className="ml-2 h-5 w-5" /></>
                        ) : (
                            <>Continue <ChevronRight className="ml-2 h-5 w-5" /></>
                        )}
                    </Button>
                </div>

            </div>
        </div>
    );
}
