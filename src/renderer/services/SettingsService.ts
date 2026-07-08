/**
 * Application settings from the renderer, via the preload bridge
 * (window.api.settings). Renderer code must never import 'electron' directly:
 * contextIsolation blocks it, and bundling the electron package crashes the
 * renderer at startup (__dirname is Node-only).
 */

import type { AppSettings } from '../../main/services/settings/SettingsManager';

class SettingsService {
  /**
   * Get all application settings
   */
  async getSettings(): Promise<AppSettings> {
    return window.api.settings.getAll() as Promise<AppSettings>;
  }

  /**
   * Update application settings
   */
  async updateSettings(settings: Partial<AppSettings>): Promise<boolean> {
    return window.api.settings.update(settings);
  }

  /**
   * Reset all settings to defaults
   */
  async resetSettings(): Promise<boolean> {
    return window.api.settings.reset();
  }

  /**
   * Get transcription settings
   */
  async getTranscriptionSettings(): Promise<AppSettings['transcription']> {
    return window.api.settings.getTranscription() as Promise<AppSettings['transcription']>;
  }

  /**
   * Update transcription settings
   */
  async updateTranscriptionSettings(
    settings: Partial<AppSettings['transcription']>
  ): Promise<boolean> {
    return window.api.settings.updateTranscription(settings);
  }

  /**
   * Get application settings
   */
  async getApplicationSettings(): Promise<AppSettings['application']> {
    return window.api.settings.getApplication() as Promise<AppSettings['application']>;
  }

  /**
   * Update application settings
   */
  async updateApplicationSettings(
    settings: Partial<AppSettings['application']>
  ): Promise<boolean> {
    return window.api.settings.updateApplication(settings);
  }

  /**
   * Get export settings
   */
  async getExportSettings(): Promise<AppSettings['export']> {
    return window.api.settings.getExport() as Promise<AppSettings['export']>;
  }

  /**
   * Update export settings
   */
  async updateExportSettings(settings: Partial<AppSettings['export']>): Promise<boolean> {
    return window.api.settings.updateExport(settings);
  }

  /**
   * Get appearance settings
   */
  async getAppearanceSettings(): Promise<AppSettings['appearance']> {
    return window.api.settings.getAppearance() as Promise<AppSettings['appearance']>;
  }

  /**
   * Update appearance settings
   */
  async updateAppearanceSettings(
    settings: Partial<AppSettings['appearance']>
  ): Promise<boolean> {
    return window.api.settings.updateAppearance(settings);
  }

  /**
   * Apply theme based on settings
   * This updates CSS variables and applies theme-specific classes
   */
  applyTheme(themeName: string): void {
    document.body.classList.remove(
      'theme-light',
      'theme-dark',
      'theme-high-contrast',
      'theme-sepia'
    );
    document.body.classList.add(`theme-${themeName}`);
  }

  /**
   * Apply font size scale
   */
  applyFontSize(scaleId: string): void {
    const scales: Record<string, number> = {
      xs: 0.8,
      sm: 0.9,
      md: 1,
      lg: 1.1,
      xl: 1.2,
    };
    const scale = scales[scaleId] || 1;
    document.documentElement.style.fontSize = `${scale}rem`;
  }

  /**
   * Apply UI options (animations, rounded corners, compact mode)
   */
  applyUIOptions(options: {
    enableAnimations: boolean;
    enableRoundedCorners: boolean;
    enableCompactMode: boolean;
  }): void {
    document.body.classList.toggle('disable-animations', !options.enableAnimations);
    document.body.classList.toggle('disable-rounded-corners', !options.enableRoundedCorners);
    document.body.classList.toggle('compact-mode', options.enableCompactMode);
  }

  /**
   * Apply all appearance settings at once
   */
  async applyAppearanceSettings(): Promise<void> {
    try {
      const appearance = await this.getAppearanceSettings();
      this.applyTheme(appearance.theme);
      this.applyFontSize(appearance.fontSize);
      this.applyUIOptions({
        enableAnimations: appearance.enableAnimations,
        enableRoundedCorners: appearance.enableRoundedCorners,
        enableCompactMode: appearance.enableCompactMode,
      });
    } catch (error) {
      console.error('Failed to apply appearance settings:', error);
    }
  }
}

export default new SettingsService();
