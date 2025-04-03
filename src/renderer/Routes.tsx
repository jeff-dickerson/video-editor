import React from 'react';
import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import Editor from './pages/Editor';
import Settings from './pages/Settings';
import NotFound from './pages/NotFound';

const AppRoutes: React.FC = () => {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Editor />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Router>
  );
};

export default AppRoutes; 