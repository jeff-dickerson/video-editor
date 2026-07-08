import { ipcMain } from 'electron';
import { SettingsManager, AppSettings } from '../services/settings/SettingsManager';

/**
 * IPC channel names for settings operations
 */
export const SETTINGS_CHANNELS = {
  GET_ALL: 'settings:get-all',
  UPDATE: 'settings:update',
  RESET: 'settings:reset',
  GET_TRANSCRIPTION: 'settings:get-transcription',
  UPDATE_TRANSCRIPTION: 'settings:update-transcription',
  GET_APPLICATION: 'settings:get-application',
  UPDATE_APPLICATION: 'settings:update-application',
  GET_EXPORT: 'settings:get-export',
  UPDATE_EXPORT: 'settings:update-export',
  GET_APPEARANCE: 'settings:get-appearance',
  UPDATE_APPEARANCE: 'settings:update-appearance'
};

/**
 * Set up IPC handlers for settings operations
 */
export function setupSettingsIPC(): void {
  const settingsManager = SettingsManager.getInstance();
  
  // Get all settings
  ipcMain.handle(SETTINGS_CHANNELS.GET_ALL, async () => {
    return settingsManager.getSettings();
  });
  
  // Update settings
  ipcMain.handle(SETTINGS_CHANNELS.UPDATE, async (_, newSettings: Partial<AppSettings>) => {
    return settingsManager.updateSettings(newSettings);
  });
  
  // Reset settings to defaults
  ipcMain.handle(SETTINGS_CHANNELS.RESET, async () => {
    return settingsManager.resetSettings();
  });
  
  // Get transcription settings
  ipcMain.handle(SETTINGS_CHANNELS.GET_TRANSCRIPTION, async () => {
    return settingsManager.getTranscriptionSettings();
  });
  
  // Update transcription settings
  ipcMain.handle(SETTINGS_CHANNELS.UPDATE_TRANSCRIPTION, async (_, settings: Partial<AppSettings['transcription']>) => {
    return settingsManager.updateTranscriptionSettings(settings);
  });
  
  // Get application settings
  ipcMain.handle(SETTINGS_CHANNELS.GET_APPLICATION, async () => {
    return settingsManager.getApplicationSettings();
  });
  
  // Update application settings
  ipcMain.handle(SETTINGS_CHANNELS.UPDATE_APPLICATION, async (_, settings: Partial<AppSettings['application']>) => {
    return settingsManager.updateApplicationSettings(settings);
  });
  
  // Get export settings
  ipcMain.handle(SETTINGS_CHANNELS.GET_EXPORT, async () => {
    return settingsManager.getExportSettings();
  });
  
  // Update export settings
  ipcMain.handle(SETTINGS_CHANNELS.UPDATE_EXPORT, async (_, settings: Partial<AppSettings['export']>) => {
    return settingsManager.updateExportSettings(settings);
  });
  
  // Get appearance settings
  ipcMain.handle(SETTINGS_CHANNELS.GET_APPEARANCE, async () => {
    return settingsManager.getAppearanceSettings();
  });
  
  // Update appearance settings
  ipcMain.handle(SETTINGS_CHANNELS.UPDATE_APPEARANCE, async (_, settings: Partial<AppSettings['appearance']>) => {
    return settingsManager.updateAppearanceSettings(settings);
  });
} 