import { useNavigate } from 'react-router-dom';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { Button } from '@/components/ui/button';
import { useOnboarding } from '@/hooks/useOnboarding';
import { useOutcomes } from '@/hooks/useOutcomes';

export default function OnboardingCompleteView() {
    const navigate = useNavigate();
    const { completeOnboarding } = useOnboarding();
    const { data: outcomes = [] } = useOutcomes();

    const handleExecute = async () => {
        await completeOnboarding();
        navigate('/');
    };

    // Filter for today's active outcomes to show a preview if possible
    const todayOutcomes = outcomes
        .filter(o => o.status === 'active')
        .slice(0, 3); // Get top 3

    return (
        <OnboardingLayout>
            <div className="space-y-8 text-center animate-fade-in-up">
                <h1 className="text-3xl font-bold tracking-tight">Processed.</h1>

                <div className="space-y-2">
                    <p className="text-muted-foreground text-lg">
                        Your plan is ready.
                    </p>
                    <p className="text-muted-foreground">
                        Focus on one thing at a time.
                    </p>
                </div>

                {todayOutcomes.length > 0 && (
                    <div className="bg-muted/30 rounded-lg p-4 text-left space-y-3 max-w-sm mx-auto border border-border/50">
                        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Up Next</div>
                        {todayOutcomes.map(o => (
                            <div key={o.id} className="truncate text-sm opacity-90">
                                • {o.title}
                            </div>
                        ))}
                    </div>
                )}

                <div className="pt-4">
                    <Button
                        className="w-full text-lg h-12 font-medium tracking-tight"
                        onClick={handleExecute}
                        autoFocus
                    >
                        Execute one
                    </Button>
                </div>
            </div>
        </OnboardingLayout>
    );
}
