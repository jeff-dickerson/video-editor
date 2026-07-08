import React, { useState, useEffect } from 'react';
import './AppearanceSettings.css';
import { useSettings } from '../../contexts/SettingsContext';

/**
 * Theme option interface
 */
interface ThemeOption {
  id: string;
  name: string;
  description: string;
  preview: string; // CSS class name for theme preview
}

/**
 * Font size option interface
 */
interface FontSizeOption {
  id: string;
  name: string;
  scale: number;
}

/**
 * AppearanceSettings props
 */
interface AppearanceSettingsProps {
  // Any props if needed
}

/**
 * Appearance settings component for UI customization
 */
const AppearanceSettings: React.FC<AppearanceSettingsProps> = () => {
  const { settings, isLoading, error: contextError, updateAppearanceSettings } = useSettings();
  
  // Available themes
  const [themes] = useState<ThemeOption[]>([
    {
      id: 'light',
      name: 'Light',
      description: 'Clean light theme with blue accents',
      preview: 'theme-preview-light'
    },
    {
      id: 'dark',
      name: 'Dark',
      description: 'Dark theme that reduces eye strain in low light',
      preview: 'theme-preview-dark'
    },
    {
      id: 'high-contrast',
      name: 'High Contrast',
      description: 'Enhanced contrast for better accessibility',
      preview: 'theme-preview-high-contrast'
    },
    {
      id: 'sepia',
      name: 'Sepia',
      description: 'Warm tones that are easy on the eyes',
      preview: 'theme-preview-sepia'
    }
  ]);
  
  // Font size options
  const [fontSizes] = useState<FontSizeOption[]>([
    { id: 'xs', name: 'Extra Small', scale: 0.8 },
    { id: 'sm', name: 'Small', scale: 0.9 },
    { id: 'md', name: 'Medium', scale: 1 },
    { id: 'lg', name: 'Large', scale: 1.1 },
    { id: 'xl', name: 'Extra Large', scale: 1.2 }
  ]);
  
  // Local state for form
  const [selectedTheme, setSelectedTheme] = useState<string>('light');
  const [selectedFontSize, setSelectedFontSize] = useState<string>('md');
  const [enableAnimations, setEnableAnimations] = useState<boolean>(true);
  const [enableRoundedCorners, setEnableRoundedCorners] = useState<boolean>(true);
  const [enableCompactMode, setEnableCompactMode] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  
  // Update local state when settings change
  useEffect(() => {
    if (settings?.appearance) {
      setSelectedTheme(settings.appearance.theme);
      setSelectedFontSize(settings.appearance.fontSize);
      setEnableAnimations(settings.appearance.enableAnimations);
      setEnableRoundedCorners(settings.appearance.enableRoundedCorners);
      setEnableCompactMode(settings.appearance.enableCompactMode);
    }
  }, [settings]);
  
  // Save settings
  const handleSaveSettings = async () => {
    setLocalError(null);
    setSuccessMessage(null);
    
    try {
      const success = await updateAppearanceSettings({
        theme: selectedTheme,
        fontSize: selectedFontSize,
        enableAnimations,
        enableRoundedCorners,
        enableCompactMode
      });
      
      if (success) {
        setSuccessMessage('Appearance settings saved successfully');
      } else {
        setLocalError('Failed to save appearance settings');
      }
    } catch (err) {
      console.error('Error saving appearance settings:', err);
      setLocalError('Failed to save appearance settings');
    }
  };
  
  // Combined error from context or local state
  const error = contextError || localError;
  
  return (
    <div className="appearance-settings">
      <h2>Appearance Settings</h2>
      
      {/* Error message */}
      {error && (
        <div className="error-message">
          <span className="error-icon">⚠️</span> {error}
        </div>
      )}
      
      {/* Success message */}
      {successMessage && (
        <div className="success-message">
          <span className="success-icon">✓</span> {successMessage}
        </div>
      )}
      
      <div className="settings-form">
        {/* Theme Selection */}
        <div className="settings-section">
          <h3>Theme</h3>
          
          <div className="theme-options">
            {themes.map(theme => (
              <div 
                key={theme.id}
                className={`theme-option ${selectedTheme === theme.id ? 'selected' : ''}`}
                onClick={() => !isLoading && setSelectedTheme(theme.id)}
              >
                <div className={`theme-preview ${theme.preview}`}></div>
                <div className="theme-details">
                  <h4>{theme.name}</h4>
                  <p>{theme.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        
        {/* Font Size Settings */}
        <div className="settings-section">
          <h3>Font Size</h3>
          
          <div className="form-group">
            <label htmlFor="font-size-select">UI Font Size:</label>
            <select
              id="font-size-select"
              value={selectedFontSize}
              onChange={(e) => setSelectedFontSize(e.target.value)}
              disabled={isLoading}
            >
              {fontSizes.map(size => (
                <option key={size.id} value={size.id}>
                  {size.name} ({size.scale}x)
                </option>
              ))}
            </select>
            <p className="field-help">The size of text in the user interface</p>
          </div>
          
          <div className="font-size-preview" style={{ fontSize: `${fontSizes.find(s => s.id === selectedFontSize)?.scale || 1}rem` }}>
            <p>This is a preview of the selected font size.</p>
          </div>
        </div>
        
        {/* UI Options */}
        <div className="settings-section">
          <h3>UI Options</h3>
          
          <div className="form-group checkbox-group">
            <label className="checkbox-container">
              <input
                type="checkbox"
                checked={enableAnimations}
                onChange={(e) => setEnableAnimations(e.target.checked)}
                disabled={isLoading}
              />
              <span className="custom-checkbox"></span>
              <span>Enable animations</span>
            </label>
            <p className="field-help">Use animations for UI transitions (disable for performance)</p>
          </div>
          
          <div className="form-group checkbox-group">
            <label className="checkbox-container">
              <input
                type="checkbox"
                checked={enableRoundedCorners}
                onChange={(e) => setEnableRoundedCorners(e.target.checked)}
                disabled={isLoading}
              />
              <span className="custom-checkbox"></span>
              <span>Use rounded corners</span>
            </label>
            <p className="field-help">Apply rounded corners to UI elements for a modern look</p>
          </div>
          
          <div className="form-group checkbox-group">
            <label className="checkbox-container">
              <input
                type="checkbox"
                checked={enableCompactMode}
                onChange={(e) => setEnableCompactMode(e.target.checked)}
                disabled={isLoading}
              />
              <span className="custom-checkbox"></span>
              <span>Compact mode</span>
            </label>
            <p className="field-help">Reduce spacing to fit more content on screen</p>
          </div>
        </div>
      </div>
      
      <div className="form-actions">
        <button
          className="button primary"
          onClick={handleSaveSettings}
          disabled={isLoading}
        >
          {isLoading ? 'Saving...' : 'Save Settings'}
        </button>
        <button
          className="button secondary"
          onClick={() => {
            if (settings?.appearance) {
              setSelectedTheme(settings.appearance.theme);
              setSelectedFontSize(settings.appearance.fontSize);
              setEnableAnimations(settings.appearance.enableAnimations);
              setEnableRoundedCorners(settings.appearance.enableRoundedCorners);
              setEnableCompactMode(settings.appearance.enableCompactMode);
            }
          }}
          disabled={isLoading}
        >
          Reset
        </button>
      </div>
    </div>
  );
};

export default AppearanceSettings; 