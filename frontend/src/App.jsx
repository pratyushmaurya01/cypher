<<<<<<< HEAD
import React, { useState } from 'react';
=======
import React, { useState, useEffect } from 'react';
>>>>>>> f596bdf79fd8cf3e01d4fad869e44f4c64a5f896
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { Features } from './components/Features';
import { HowItWorks } from './components/HowItWorks';
import { ArchitecturePreview, WhyCypher } from './components/Architecture';
import { CtaAndFooter } from './components/CtaAndFooter';
<<<<<<< HEAD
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
=======
import { ChatWorkspace } from './components/chat/ChatWorkspace';

function getInitialMode() {
  if (typeof window === 'undefined') return 'landing';
  const path = window.location.pathname;
  // If user is at /chat (or refreshed on /chat), keep them in chat
  if (path === '/chat' || path.startsWith('/chat')) {
    return 'chat';
  }
  return 'landing';
>>>>>>> f596bdf79fd8cf3e01d4fad869e44f4c64a5f896
}

export function App() {
  const [currentMode, setCurrentMode] = useState(getInitialMode);

  // Sync mode with browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      if (path === '/chat' || path.startsWith('/chat')) {
        setCurrentMode('chat');
      } else {
        setCurrentMode('landing');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToChat = () => {
    if (window.location.pathname !== '/chat') {
      window.history.pushState(null, '', '/chat');
    }
    setCurrentMode('chat');
  };

  const navigateToLanding = () => {
    if (window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
    setCurrentMode('landing');
  };

  return (
    <ThemeProvider>
<<<<<<< HEAD
      <AuthProvider>
        <AppContent />
      </AuthProvider>
=======
      {currentMode === 'chat' ? (
        <ChatWorkspace onBackToLanding={navigateToLanding} />
      ) : (
        <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] transition-colors selection:bg-indigo-500 selection:text-white">
          <Navbar onOpenChat={navigateToChat} />
          <main>
            <Hero onOpenChat={navigateToChat} />
            <Features />
            <HowItWorks />
            <ArchitecturePreview />
            <WhyCypher />
            <CtaAndFooter onOpenChat={navigateToChat} />
          </main>
        </div>
      )}
>>>>>>> f596bdf79fd8cf3e01d4fad869e44f4c64a5f896
    </ThemeProvider>
  );
}

export default App;
