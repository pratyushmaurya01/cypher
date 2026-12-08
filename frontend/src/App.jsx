import React, { useState, useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { Features } from './components/Features';
import { HowItWorks } from './components/HowItWorks';
import { ArchitecturePreview, WhyCypher } from './components/Architecture';
import { CtaAndFooter } from './components/CtaAndFooter';
import { ChatWorkspace } from './components/chat/ChatWorkspace';

function getInitialMode() {
  if (typeof window === 'undefined') return 'landing';
  const path = window.location.pathname;
  // If user is at /chat (or refreshed on /chat), keep them in chat
  if (path === '/chat' || path.startsWith('/chat')) {
    return 'chat';
  }
  return 'landing';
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
    </ThemeProvider>
  );
}

export default App;
