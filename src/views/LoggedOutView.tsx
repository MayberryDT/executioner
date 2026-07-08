import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';

export function LoggedOutView() {
    const navigate = useNavigate();

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
            <h1 className="mb-2 text-2xl font-bold tracking-tight">Logged out</h1>
            <p className="mb-8 text-muted-foreground">
                Execution paused.
            </p>

            <Button
                onClick={() => navigate('/auth')}
                className="gap-2"
            >
                <LogIn className="h-4 w-4" />
                Log In
            </Button>
        </div>
    );
}
