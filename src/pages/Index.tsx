import { useState } from 'react';
import { Navigation } from '@/components/Navigation';
import { HomeView } from '@/views/HomeView';
import { PlanView } from '@/views/PlanView';
import { BrainDumpView } from '@/views/BrainDumpView';
import { KillListView } from '@/views/KillListView';
import { PlaybooksView } from '@/views/PlaybooksView';
import { ExecutedView } from '@/views/ExecutedView';
import { useMissedOutcomesSweep } from '@/hooks/useMissedOutcomesSweep';

type View = 'home' | 'plan' | 'braindump' | 'killlist' | 'playbooks' | 'executed';

const Index = () => {
  const [currentView, setCurrentView] = useState<View>('home');

  // Run missed outcomes sweep on app load
  useMissedOutcomesSweep();

  const handleViewChange = (v: View) => setCurrentView(v);

  return (
    <div className="dark min-h-screen bg-background text-foreground overflow-x-hidden">
      {currentView === 'home' && (
        <HomeView
          currentView="home"
          onViewChange={handleViewChange}
        />
      )}
      {currentView === 'plan' && (
        <PlanView
          currentView="plan"
          onViewChange={handleViewChange}
        />
      )}
      {currentView === 'braindump' && (
        <BrainDumpView
          onSuccess={() => setCurrentView('home')}
          currentView="braindump"
          onViewChange={handleViewChange}
        />
      )}
      {currentView === 'killlist' && (
        <KillListView
          currentView="killlist"
          onViewChange={handleViewChange}
        />
      )}
      {currentView === 'playbooks' && (
        <PlaybooksView
          currentView="playbooks"
          onViewChange={handleViewChange}
        />
      )}
      {currentView === 'executed' && (
        <ExecutedView
          currentView="executed"
          onViewChange={handleViewChange}
        />
      )}

      <Navigation
        currentView={currentView}
        onViewChange={handleViewChange}
      />
    </div>
  );
};

export default Index;
