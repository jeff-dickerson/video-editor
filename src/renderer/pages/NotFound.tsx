import React from 'react';
import { Link } from 'react-router-dom';
import '../styles/NotFound.css';

const NotFound: React.FC = () => {
  return (
    <div className="not-found-container">
      <header className="not-found-header">
        <h1>Page Not Found</h1>
      </header>
      <main className="not-found-main">
        <h2>404</h2>
        <p>The page you are looking for does not exist.</p>
        <Link to="/" className="back-link">Go back to Editor</Link>
      </main>
    </div>
  );
};

export default NotFound; 