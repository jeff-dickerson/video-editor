import React from 'react';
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
        <button>Settings</button>
      </Toolbar>
    </header>
  );
};

export default Header; 