import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';

/**
 * Application settings interface
 */
export interface AppSettings {
  // Transcription settings
  transcription: {
    language: string;
    model: string;
    autoTranscribe: boolean;
  };
  
  // Application settings
  application: {
    autoSaveInterval: number; // in minutes
    showTimecodes: boolean;
    enableHardwareAcceleration: boolean;
  };
  
  // Export settings
  export: {
    defaultFormat: string;
  };
  
  // Appearance settings
  appearance: {
    theme: string;
    fontSize: string;
    enableAnimations: boolean;
    enableRoundedCorners: boolean;
    enableCompactMode: boolean;
  };
}

/**
 * Default application settings
 */
const DEFAULT_SETTINGS: AppSettings = {
  transcription: {
    language: 'en',
    model: 'whisper-1',
    autoTranscribe: false
  },
  application: {
    autoSaveInterval: 5,
    showTimecodes: true,
    enableHardwareAcceleration: true
  },
  export: {
    defaultFormat: 'mp4'
  },
  appearance: {
    theme: 'light',
    fontSize: 'md',
    enableAnimations: true,
    enableRoundedCorners: true,
    enableCompactMode: false
  }
};

/**
 * Manager for application settings
 */
export class SettingsManager {
  private static instance: SettingsManager;
  private settings: AppSettings;
  private settingsFilePath: string;
  
  /**
   * Private constructor (singleton pattern)
   */
  private constructor() {
    // Set up settings file path in app's user data directory
    this.settingsFilePath = path.join(
      app.getPath('userData'),
      'settings.json'
    );
    
    // Load settings from file or use defaults
    this.settings = this.loadSettings();
  }
  
  /**
   * Get singleton instance
   */
  public static getInstance(): SettingsManager {
    if (!SettingsManager.instance) {
      SettingsManager.instance = new SettingsManager();
    }
    return SettingsManager.instance;
  }
  
  /**
   * Load settings from file
   */
  private loadSettings(): AppSettings {
    try {
      if (fs.existsSync(this.settingsFilePath)) {
        const data = fs.readFileSync(this.settingsFilePath, 'utf8');
        const savedSettings = JSON.parse(data) as Partial<AppSettings>;
        
        // Merge saved settings with defaults to ensure all properties exist
        return this.mergeWithDefaults(savedSettings);
      }
    } catch (error) {
      console.error('Failed to load settings file:', error);
    }
    
    // Return default settings if file doesn't exist or is invalid
    return { ...DEFAULT_SETTINGS };
  }
  
  /**
   * Merge saved settings with defaults to ensure all settings exist
   */
  private mergeWithDefaults(savedSettings: Partial<AppSettings>): AppSettings {
    // Deep merge of saved settings with defaults
    return {
      transcription: {
        ...DEFAULT_SETTINGS.transcription,
        ...savedSettings.transcription
      },
      application: {
        ...DEFAULT_SETTINGS.application,
        ...savedSettings.application
      },
      export: {
        ...DEFAULT_SETTINGS.export,
        ...savedSettings.export
      },
      appearance: {
        ...DEFAULT_SETTINGS.appearance,
        ...savedSettings.appearance
      }
    };
  }
  
  /**
   * Save settings to file
   */
  private saveSettings(): boolean {
    try {
      fs.writeFileSync(
        this.settingsFilePath, 
        JSON.stringify(this.settings, null, 2),
        'utf8'
      );
      return true;
    } catch (error) {
      console.error('Failed to save settings:', error);
      return false;
    }
  }
  
  /**
   * Get all settings
   */
  public getSettings(): AppSettings {
    return { ...this.settings };
  }
  
  /**
   * Update settings
   * @param newSettings Partial settings to update
   * @returns Success status
   */
  public updateSettings(newSettings: Partial<AppSettings>): boolean {
    // Deep merge new settings with existing settings
    this.settings = {
      transcription: {
        ...this.settings.transcription,
        ...newSettings.transcription
      },
      application: {
        ...this.settings.application,
        ...newSettings.application
      },
      export: {
        ...this.settings.export,
        ...newSettings.export
      },
      appearance: {
        ...this.settings.appearance,
        ...newSettings.appearance
      }
    };
    
    // Save to file
    return this.saveSettings();
  }
  
  /**
   * Reset all settings to defaults
   * @returns Success status
   */
  public resetSettings(): boolean {
    this.settings = { ...DEFAULT_SETTINGS };
    return this.saveSettings();
  }
  
  /**
   * Get transcription settings
   */
  public getTranscriptionSettings() {
    return { ...this.settings.transcription };
  }
  
  /**
   * Get application settings
   */
  public getApplicationSettings() {
    return { ...this.settings.application };
  }
  
  /**
   * Get export settings
   */
  public getExportSettings() {
    return { ...this.settings.export };
  }
  
  /**
   * Get appearance settings
   */
  public getAppearanceSettings() {
    return { ...this.settings.appearance };
  }
  
  /**
   * Update transcription settings
   */
  public updateTranscriptionSettings(
    settings: Partial<AppSettings['transcription']>
  ): boolean {
    this.settings.transcription = {
      ...this.settings.transcription,
      ...settings
    };
    return this.saveSettings();
  }
  
  /**
   * Update application settings
   */
  public updateApplicationSettings(
    settings: Partial<AppSettings['application']>
  ): boolean {
    this.settings.application = {
      ...this.settings.application,
      ...settings
    };
    return this.saveSettings();
  }
  
  /**
   * Update export settings
   */
  public updateExportSettings(
    settings: Partial<AppSettings['export']>
  ): boolean {
    this.settings.export = {
      ...this.settings.export,
      ...settings
    };
    return this.saveSettings();
  }
  
  /**
   * Update appearance settings
   */
  public updateAppearanceSettings(
    settings: Partial<AppSettings['appearance']>
  ): boolean {
    this.settings.appearance = {
      ...this.settings.appearance,
      ...settings
    };
    return this.saveSettings();
  }
} 