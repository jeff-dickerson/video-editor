import React, { useState } from 'react';
import ApiKeyManager from './ApiKeyManager';
import GeneralSettings from './GeneralSettings';
import AppearanceSettings from './AppearanceSettings';
import './SettingsPage.css';

/**
 * Enum for settings tabs
 */
enum SettingsTab {
  API_KEYS = 'api-keys',
  GENERAL = 'general',
  APPEARANCE = 'appearance'
}

/**
 * Settings page component with tabs
 */
const SettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(SettingsTab.API_KEYS);

  const handleTabChange = (tab: SettingsTab) => {
    setActiveTab(tab);
  };

  return (
    <div className="settings-page">
      <div className="settings-sidebar">
        <h1>Settings</h1>
        <nav className="settings-nav">
          <button
            className={`tab-button ${activeTab === SettingsTab.API_KEYS ? 'active' : ''}`}
            onClick={() => handleTabChange(SettingsTab.API_KEYS)}
          >
            API Key Management
          </button>
          <button
            className={`tab-button ${activeTab === SettingsTab.GENERAL ? 'active' : ''}`}
            onClick={() => handleTabChange(SettingsTab.GENERAL)}
          >
            General
          </button>
          <button
            className={`tab-button ${activeTab === SettingsTab.APPEARANCE ? 'active' : ''}`}
            onClick={() => handleTabChange(SettingsTab.APPEARANCE)}
          >
            Appearance
          </button>
        </nav>
      </div>
      
      <div className="settings-content">
        {activeTab === SettingsTab.API_KEYS && (
          <ApiKeyManager />
        )}
        
        {activeTab === SettingsTab.GENERAL && (
          <GeneralSettings />
        )}
        
        {activeTab === SettingsTab.APPEARANCE && (
          <AppearanceSettings />
        )}
      </div>
    </div>
  );
};

export default SettingsPage; 