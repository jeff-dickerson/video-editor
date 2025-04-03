import React from 'react';
import { Link } from 'react-router-dom';
import '../styles/Settings.css';

const Settings: React.FC = () => {
  return (
    <div className="settings-container">
      <header className="settings-header">
        <h1>Settings</h1>
        <nav className="main-nav">
          <Link to="/">Back to Editor</Link>
        </nav>
      </header>
      <main className="settings-main">
        <h2>Application Settings</h2>
        <p>Settings options will appear here.</p>
      </main>
    </div>
  );
};

export default Settings; 