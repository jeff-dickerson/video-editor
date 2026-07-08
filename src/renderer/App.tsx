import React, { useEffect, memo } from 'react';
import AppRoutes from './Routes';
import './styles/App.css';
import { SettingsProvider } from './contexts/SettingsContext';
import { MediaProvider } from './contexts/MediaContext';
import SettingsService from './services/SettingsService';
import ErrorBoundary from './components/common/ErrorBoundary';

const App: React.FC = memo(() => {
  // Apply appearance settings on app start
  useEffect(() => {
    const initializeAppearance = async () => {
      try {
        await SettingsService.applyAppearanceSettings();
      } catch (error) {
        console.error('Failed to initialize appearance settings:', error);
        // Fallback to default theme
        document.body.className = 'theme-light';
      }
    };
    
    initializeAppearance();
  }, []);
  
  return (
    <ErrorBoundary>
      <SettingsProvider>
        <MediaProvider>
          <AppRoutes />
        </MediaProvider>
      </SettingsProvider>
    </ErrorBoundary>
  );
});

App.displayName = 'App';

export default App; 