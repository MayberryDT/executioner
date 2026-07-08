import { LogOut, User, Settings, Mail, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/hooks/useAuth';
import { useAccountAccess } from '@/hooks/useAccountAccess';
import { SettingsDialog } from './SettingsDialog';

export function AccountMenu() {
    const { user, session, isAuthenticated, signOut } = useAuth();
    const navigate = useNavigate();
    const [showSettings, setShowSettings] = useState(false);
    const { subscriptionType } = useAccountAccess({
        isAuthenticated,
        session,
        enabled: Boolean(user),
    });
    const isLifetime = subscriptionType === 'lifetime';

    const handleSignOut = async () => {
        await signOut();
        navigate('/logged-out');
    };

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-foreground"
                        title="Account"
                    >
                        <User size={20} strokeWidth={2} style={{ width: '20px', height: '20px' }} />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel className="font-normal">
                        <div className="flex flex-col space-y-1">
                            <p className="text-sm font-medium leading-none">Account</p>
                            <p className="text-xs leading-none text-muted-foreground">
                                {user?.email}
                            </p>
                            {isLifetime && (
                                <p className="text-xs font-semibold text-orange-500 flex items-center gap-1 mt-1">
                                    <Sparkles className="h-3 w-3" />
                                    Lifetime Member
                                </p>
                            )}
                        </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />

                    <DropdownMenuItem onClick={() => setShowSettings(true)}>
                        <Settings className="mr-2 h-4 w-4" />
                        <span>Settings</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => window.location.href = 'mailto:admin@executionr.com'}>
                        <Mail className="mr-2 h-4 w-4" />
                        <span>Contact Admin</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleSignOut} className="text-red-600 focus:text-red-600">
                        <LogOut className="mr-2 h-4 w-4" />
                        <span>Log out</span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <SettingsDialog open={showSettings} onOpenChange={setShowSettings} />
        </>
    );
}
