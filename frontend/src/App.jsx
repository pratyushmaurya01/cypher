import React, { useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { Features } from './components/Features';
import { HowItWorks } from './components/HowItWorks';
import { ArchitecturePreview, WhyCypher } from './components/Architecture';
import { CtaAndFooter } from './components/CtaAndFooter';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';

function AppContent() {
  const { user } = useAuth();
  const [view, setView] = useState('landing'); // 'landing' | 'auth' | 'workspace'

  if (view === 'auth') {
    return (
      <AuthPage
        onBack={() => setView('landing')}
        onSuccess={() => setView('workspace')}
      />
    );
  }

  if (view === 'workspace') {
    if (!user) {
      return (
        <AuthPage
          onBack={() => setView('landing')}
          onSuccess={() => setView('workspace')}
        />
      );
    }
    return <DashboardPage onGoHome={() => setView('landing')} />;
  }

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] transition-colors selection:bg-indigo-500 selection:text-white">
      <Navbar />
      <div className="fixed bottom-6 right-6 z-50">
        <button
          type="button"
          onClick={() => setView(user ? 'workspace' : 'auth')}
          className="px-5 py-3 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-lg shadow-indigo-500/30 transition-all"
        >
          {user ? 'Open Workspace →' : 'Launch Cypher App →'}
        </button>
      </div>
      <main>
        <Hero />
        <Features />
        <HowItWorks />
        <ArchitecturePreview />
        <WhyCypher />
        <CtaAndFooter />
      </main>
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
