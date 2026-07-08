import React from 'react';
import { Link } from 'react-router-dom';
import Toolbar from '../common/Toolbar';
import './Header.css';

const Header: React.FC = () => {
  return (
    <header className="header">
      <div className="logo">Video Editor</div>
      <Toolbar>
        <button>New</button>
        <button>Open</button>
        <button>Save</button>
        <div className="separator"></div>
        <button>Undo</button>
        <button>Redo</button>
        <div className="separator"></div>
        <Link to="/timeline-demo" className="toolbar-button">Timeline Demo</Link>
        <Link to="/settings" className="settings-button">Settings</Link>
      </Toolbar>
    </header>
  );
};

export default Header; 