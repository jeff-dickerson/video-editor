import React from 'react';
import { Link } from 'react-router-dom';
import SettingsPage from '../components/settings/SettingsPage';
import '../styles/Settings.css';

const Settings: React.FC = () => {
  return (
    <div className="settings-container">
      <header className="settings-header">
        <h1>Settings</h1>
        <nav className="main-nav">
          <Link to="/">Back to Studio</Link>
        </nav>
      </header>
      <main className="settings-content-container">
        <SettingsPage />
      </main>
    </div>
  );
};

export default Settings; 