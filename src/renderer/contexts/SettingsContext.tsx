import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import SettingsService from '../services/SettingsService';
import type { AppSettings } from '../../main/services/settings/SettingsManager';

/**
 * Settings context interface
 */
interface SettingsContextType {
  // Settings data
  settings: AppSettings | null;
  isLoading: boolean;
  error: string | null;
  
  // Loading functions
  loadSettings: () => Promise<void>;
  loadTranscriptionSettings: () => Promise<void>;
  loadApplicationSettings: () => Promise<void>;
  loadExportSettings: () => Promise<void>;
  loadAppearanceSettings: () => Promise<void>;
  
  // Update functions
  updateSettings: (settings: Partial<AppSettings>) => Promise<boolean>;
  updateTranscriptionSettings: (settings: Partial<AppSettings['transcription']>) => Promise<boolean>;
  updateApplicationSettings: (settings: Partial<AppSettings['application']>) => Promise<boolean>;
  updateExportSettings: (settings: Partial<AppSettings['export']>) => Promise<boolean>;
  updateAppearanceSettings: (settings: Partial<AppSettings['appearance']>) => Promise<boolean>;
  
  // Reset function
  resetSettings: () => Promise<boolean>;
  
  // Apply appearance settings
  applyAppearanceSettings: () => Promise<void>;
}

// Create context with default values
const SettingsContext = createContext<SettingsContextType>({
  settings: null,
  isLoading: false,
  error: null,
  
  loadSettings: async () => {},
  loadTranscriptionSettings: async () => {},
  loadApplicationSettings: async () => {},
  loadExportSettings: async () => {},
  loadAppearanceSettings: async () => {},
  
  updateSettings: async () => false,
  updateTranscriptionSettings: async () => false,
  updateApplicationSettings: async () => false,
  updateExportSettings: async () => false,
  updateAppearanceSettings: async () => false,
  
  resetSettings: async () => false,
  
  applyAppearanceSettings: async () => {},
});

/**
 * Settings provider props
 */
interface SettingsProviderProps {
  children: ReactNode;
}

/**
 * Settings provider component
 */
export const SettingsProvider: React.FC<SettingsProviderProps> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  
  // Load settings on mount
  useEffect(() => {
    loadSettings();
  }, []);
  
  // Apply appearance settings whenever they change
  useEffect(() => {
    if (settings?.appearance) {
      applyAppearanceSettings();
    }
  }, [settings?.appearance]);
  
  /**
   * Load all settings
   */
  const loadSettings = async (): Promise<void> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const loadedSettings = await SettingsService.getSettings();
      setSettings(loadedSettings);
      setIsLoading(false);
    } catch (err) {
      console.error('Failed to load settings:', err);
      setError('Failed to load settings. Please try again.');
      setIsLoading(false);
    }
  };
  
  /**
   * Load transcription settings
   */
  const loadTranscriptionSettings = async (): Promise<void> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const transcriptionSettings = await SettingsService.getTranscriptionSettings();
      setSettings(prev => prev ? {
        ...prev,
        transcription: transcriptionSettings
      } : null);
      setIsLoading(false);
    } catch (err) {
      console.error('Failed to load transcription settings:', err);
      setError('Failed to load transcription settings. Please try again.');
      setIsLoading(false);
    }
  };
  
  /**
   * Load application settings
   */
  const loadApplicationSettings = async (): Promise<void> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const applicationSettings = await SettingsService.getApplicationSettings();
      setSettings(prev => prev ? {
        ...prev,
        application: applicationSettings
      } : null);
      setIsLoading(false);
    } catch (err) {
      console.error('Failed to load application settings:', err);
      setError('Failed to load application settings. Please try again.');
      setIsLoading(false);
    }
  };
  
  /**
   * Load export settings
   */
  const loadExportSettings = async (): Promise<void> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const exportSettings = await SettingsService.getExportSettings();
      setSettings(prev => prev ? {
        ...prev,
        export: exportSettings
      } : null);
      setIsLoading(false);
    } catch (err) {
      console.error('Failed to load export settings:', err);
      setError('Failed to load export settings. Please try again.');
      setIsLoading(false);
    }
  };
  
  /**
   * Load appearance settings
   */
  const loadAppearanceSettings = async (): Promise<void> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const appearanceSettings = await SettingsService.getAppearanceSettings();
      setSettings(prev => prev ? {
        ...prev,
        appearance: appearanceSettings
      } : null);
      setIsLoading(false);
    } catch (err) {
      console.error('Failed to load appearance settings:', err);
      setError('Failed to load appearance settings. Please try again.');
      setIsLoading(false);
    }
  };
  
  /**
   * Update all settings
   */
  const updateSettings = async (newSettings: Partial<AppSettings>): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const success = await SettingsService.updateSettings(newSettings);
      
      if (success) {
        await loadSettings();
      }
      
      setIsLoading(false);
      return success;
    } catch (err) {
      console.error('Failed to update settings:', err);
      setError('Failed to update settings. Please try again.');
      setIsLoading(false);
      return false;
    }
  };
  
  /**
   * Update transcription settings
   */
  const updateTranscriptionSettings = async (
    newSettings: Partial<AppSettings['transcription']>
  ): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const success = await SettingsService.updateTranscriptionSettings(newSettings);
      
      if (success) {
        await loadTranscriptionSettings();
      }
      
      setIsLoading(false);
      return success;
    } catch (err) {
      console.error('Failed to update transcription settings:', err);
      setError('Failed to update transcription settings. Please try again.');
      setIsLoading(false);
      return false;
    }
  };
  
  /**
   * Update application settings
   */
  const updateApplicationSettings = async (
    newSettings: Partial<AppSettings['application']>
  ): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const success = await SettingsService.updateApplicationSettings(newSettings);
      
      if (success) {
        await loadApplicationSettings();
      }
      
      setIsLoading(false);
      return success;
    } catch (err) {
      console.error('Failed to update application settings:', err);
      setError('Failed to update application settings. Please try again.');
      setIsLoading(false);
      return false;
    }
  };
  
  /**
   * Update export settings
   */
  const updateExportSettings = async (
    newSettings: Partial<AppSettings['export']>
  ): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const success = await SettingsService.updateExportSettings(newSettings);
      
      if (success) {
        await loadExportSettings();
      }
      
      setIsLoading(false);
      return success;
    } catch (err) {
      console.error('Failed to update export settings:', err);
      setError('Failed to update export settings. Please try again.');
      setIsLoading(false);
      return false;
    }
  };
  
  /**
   * Update appearance settings
   */
  const updateAppearanceSettings = async (
    newSettings: Partial<AppSettings['appearance']>
  ): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const success = await SettingsService.updateAppearanceSettings(newSettings);
      
      if (success) {
        await loadAppearanceSettings();
      }
      
      setIsLoading(false);
      return success;
    } catch (err) {
      console.error('Failed to update appearance settings:', err);
      setError('Failed to update appearance settings. Please try again.');
      setIsLoading(false);
      return false;
    }
  };
  
  /**
   * Reset all settings to defaults
   */
  const resetSettings = async (): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    
    try {
      const success = await SettingsService.resetSettings();
      
      if (success) {
        await loadSettings();
      }
      
      setIsLoading(false);
      return success;
    } catch (err) {
      console.error('Failed to reset settings:', err);
      setError('Failed to reset settings. Please try again.');
      setIsLoading(false);
      return false;
    }
  };
  
  /**
   * Apply appearance settings from the current state
   */
  const applyAppearanceSettings = async (): Promise<void> => {
    if (!settings?.appearance) return;
    
    try {
      SettingsService.applyTheme(settings.appearance.theme);
      SettingsService.applyFontSize(settings.appearance.fontSize);
      SettingsService.applyUIOptions({
        enableAnimations: settings.appearance.enableAnimations,
        enableRoundedCorners: settings.appearance.enableRoundedCorners,
        enableCompactMode: settings.appearance.enableCompactMode
      });
    } catch (err) {
      console.error('Failed to apply appearance settings:', err);
      setError('Failed to apply appearance settings. Please try again.');
    }
  };
  
  // Context value
  const contextValue: SettingsContextType = {
    settings,
    isLoading,
    error,
    
    loadSettings,
    loadTranscriptionSettings,
    loadApplicationSettings,
    loadExportSettings,
    loadAppearanceSettings,
    
    updateSettings,
    updateTranscriptionSettings,
    updateApplicationSettings,
    updateExportSettings,
    updateAppearanceSettings,
    
    resetSettings,
    
    applyAppearanceSettings
  };
  
  return (
    <SettingsContext.Provider value={contextValue}>
      {children}
    </SettingsContext.Provider>
  );
};

/**
 * Hook to use settings context
 */
export const useSettings = (): SettingsContextType => {
  const context = useContext(SettingsContext);
  
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  
  return context;
};

export default SettingsContext; 