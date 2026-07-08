import { useNavigate } from 'react-router-dom';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { Button } from '@/components/ui/button';

export default function OnboardingRulesView() {
    const navigate = useNavigate();

    return (
        <OnboardingLayout>
            <div className="space-y-6 text-center animate-fade-in-up">
                <div className="space-y-4 text-muted-foreground text-lg leading-relaxed">
                    <p>Executioner is not a todo list.</p>
                    <p>Dump everything.</p>
                    <p>Do not organize.</p>
                    <p>Process.</p>
                    <p>Execute one.</p>
                </div>

                <div className="pt-8">
                    <Button
                        className="w-full text-lg h-12 font-medium tracking-tight"
                        onClick={() => navigate('/onboarding/brain-dump')}
                        autoFocus
                    >
                        Start Brain Dump
                    </Button>
                </div>
            </div>
        </OnboardingLayout>
    );
}
