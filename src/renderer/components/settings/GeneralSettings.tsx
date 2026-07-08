import React, { useState, useEffect } from 'react';
import './GeneralSettings.css';
import { useSettings } from '../../contexts/SettingsContext';

/**
 * Language selection options
 */
interface Language {
  code: string;
  name: string;
}

/**
 * AI model options
 */
interface AIModel {
  id: string;
  name: string;
  provider: string;
  description: string;
}

/**
 * General settings props
 */
interface GeneralSettingsProps {
  // Any props if needed
}

/**
 * General settings component
 */
const GeneralSettings: React.FC<GeneralSettingsProps> = () => {
  const { settings, isLoading, error: contextError, updateTranscriptionSettings, updateApplicationSettings, updateExportSettings } = useSettings();
  
  // Languages
  const [languages] = useState<Language[]>([
    { code: 'en', name: 'English' },
    { code: 'es', name: 'Spanish' },
    { code: 'fr', name: 'French' },
    { code: 'de', name: 'German' },
    { code: 'zh', name: 'Chinese' },
    { code: 'ja', name: 'Japanese' },
    { code: 'ko', name: 'Korean' },
    { code: 'ru', name: 'Russian' },
    { code: 'ar', name: 'Arabic' },
    { code: 'hi', name: 'Hindi' },
  ]);
  
  // AI Models
  const [aiModels] = useState<AIModel[]>([
    { 
      id: 'whisper-1', 
      name: 'Whisper (Default)',
      provider: 'OpenAI',
      description: 'High accuracy speech recognition model'
    },
    { 
      id: 'google-standard', 
      name: 'Speech-to-Text Standard',
      provider: 'Google Cloud',
      description: 'General purpose speech recognition'
    },
    { 
      id: 'azure-base', 
      name: 'Speech Services Base',
      provider: 'Azure',
      description: 'Cost-effective transcription service'
    },
    { 
      id: 'azure-neural', 
      name: 'Speech Services Neural',
      provider: 'Azure',
      description: 'Higher accuracy with neural voice models'
    },
    { 
      id: 'aws-standard', 
      name: 'Transcribe Standard',
      provider: 'AWS',
      description: 'Amazon Transcribe standard model'
    }
  ]);
  
  // Local state for form
  const [selectedLanguage, setSelectedLanguage] = useState<string>('en');
  const [selectedModel, setSelectedModel] = useState<string>('whisper-1');
  const [autoSaveInterval, setAutoSaveInterval] = useState<number>(5);
  const [defaultExportFormat, setDefaultExportFormat] = useState<string>('mp4');
  const [enableHardwareAcceleration, setEnableHardwareAcceleration] = useState<boolean>(true);
  const [showTimecodes, setShowTimecodes] = useState<boolean>(true);
  const [enableAutoTranscription, setEnableAutoTranscription] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  
  // Update local state when settings change
  useEffect(() => {
    if (settings) {
      setSelectedLanguage(settings.transcription.language);
      setSelectedModel(settings.transcription.model);
      setEnableAutoTranscription(settings.transcription.autoTranscribe);
      
      setAutoSaveInterval(settings.application.autoSaveInterval);
      setShowTimecodes(settings.application.showTimecodes);
      setEnableHardwareAcceleration(settings.application.enableHardwareAcceleration);
      
      setDefaultExportFormat(settings.export.defaultFormat);
    }
  }, [settings]);
  
  // Save settings
  const handleSaveSettings = async () => {
    setLocalError(null);
    setSuccessMessage(null);
    
    try {
      // Save transcription settings
      const transcriptionSuccess = await updateTranscriptionSettings({
        language: selectedLanguage,
        model: selectedModel,
        autoTranscribe: enableAutoTranscription
      });
      
      // Save application settings
      const applicationSuccess = await updateApplicationSettings({
        autoSaveInterval,
        showTimecodes,
        enableHardwareAcceleration
      });
      
      // Save export settings
      const exportSuccess = await updateExportSettings({
        defaultFormat: defaultExportFormat
      });
      
      if (transcriptionSuccess && applicationSuccess && exportSuccess) {
        setSuccessMessage('Settings saved successfully');
      } else {
        setLocalError('Failed to save some settings');
      }
    } catch (err) {
      console.error('Error saving settings:', err);
      setLocalError('Failed to save settings');
    }
  };
  
  // Combined error from context or local state
  const error = contextError || localError;
  
  return (
    <div className="general-settings">
      <h2>General Settings</h2>
      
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
        {/* Transcription Settings Section */}
        <div className="settings-section">
          <h3>Transcription Settings</h3>
          
          <div className="form-group">
            <label htmlFor="language-select">Default Language:</label>
            <select
              id="language-select"
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              disabled={isLoading}
            >
              {languages.map(lang => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
            <p className="field-help">The primary language used for transcription</p>
          </div>
          
          <div className="form-group">
            <label htmlFor="model-select">Default AI Model:</label>
            <select
              id="model-select"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              disabled={isLoading}
            >
              {aiModels.map(model => (
                <option key={model.id} value={model.id}>
                  {model.name} ({model.provider})
                </option>
              ))}
            </select>
            <p className="field-help">
              {aiModels.find(m => m.id === selectedModel)?.description || 'Select an AI model'}
            </p>
          </div>
          
          <div className="form-group checkbox-group">
            <label className="checkbox-container">
              <input
                type="checkbox"
                checked={enableAutoTranscription}
                onChange={(e) => setEnableAutoTranscription(e.target.checked)}
                disabled={isLoading}
              />
              <span className="custom-checkbox"></span>
              <span>Automatically transcribe new videos</span>
            </label>
            <p className="field-help">Start transcription when videos are imported</p>
          </div>
        </div>
        
        {/* Application Settings Section */}
        <div className="settings-section">
          <h3>Application Settings</h3>
          
          <div className="form-group">
            <label htmlFor="autosave-interval">Auto-Save Interval (minutes):</label>
            <input
              id="autosave-interval"
              type="number"
              min="1"
              max="60"
              value={autoSaveInterval}
              onChange={(e) => setAutoSaveInterval(parseInt(e.target.value) || 5)}
              disabled={isLoading}
            />
            <p className="field-help">How often to automatically save your project</p>
          </div>
          
          <div className="form-group checkbox-group">
            <label className="checkbox-container">
              <input
                type="checkbox"
                checked={showTimecodes}
                onChange={(e) => setShowTimecodes(e.target.checked)}
                disabled={isLoading}
              />
              <span className="custom-checkbox"></span>
              <span>Show timecodes in transcript</span>
            </label>
            <p className="field-help">Display timestamp information in the transcript editor</p>
          </div>
          
          <div className="form-group checkbox-group">
            <label className="checkbox-container">
              <input
                type="checkbox"
                checked={enableHardwareAcceleration}
                onChange={(e) => setEnableHardwareAcceleration(e.target.checked)}
                disabled={isLoading}
              />
              <span className="custom-checkbox"></span>
              <span>Enable hardware acceleration</span>
            </label>
            <p className="field-help">Uses your GPU for better performance (requires restart)</p>
          </div>
        </div>
        
        {/* Export Settings Section */}
        <div className="settings-section">
          <h3>Export Settings</h3>
          
          <div className="form-group">
            <label htmlFor="export-format">Default Export Format:</label>
            <select
              id="export-format"
              value={defaultExportFormat}
              onChange={(e) => setDefaultExportFormat(e.target.value)}
              disabled={isLoading}
            >
              <option value="mp4">MP4 Video</option>
              <option value="mov">QuickTime MOV</option>
              <option value="avi">AVI</option>
              <option value="webm">WebM</option>
              <option value="mkv">MKV</option>
            </select>
            <p className="field-help">Default file format when exporting videos</p>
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
            if (settings) {
              setSelectedLanguage(settings.transcription.language);
              setSelectedModel(settings.transcription.model);
              setEnableAutoTranscription(settings.transcription.autoTranscribe);
              setAutoSaveInterval(settings.application.autoSaveInterval);
              setShowTimecodes(settings.application.showTimecodes);
              setEnableHardwareAcceleration(settings.application.enableHardwareAcceleration);
              setDefaultExportFormat(settings.export.defaultFormat);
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

export default GeneralSettings; 