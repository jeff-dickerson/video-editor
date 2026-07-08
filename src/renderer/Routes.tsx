import React from 'react';
import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import Editor from './pages/Editor';
import Studio from './pages/Studio';
import Settings from './pages/Settings';
import NotFound from './pages/NotFound';
import TimelineDemo from './pages/TimelineDemo';
import BasicDemo from './pages/BasicDemo';
import DebugOverlay from './components/debug/DebugOverlay';

const AppRoutes: React.FC = () => {
  return (
    <Router>
      <>
        <Routes>
          <Route path="/" element={<Studio />} />
          <Route path="/classic" element={<Editor />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/timeline-demo" element={<TimelineDemo />} />
          <Route path="/basic-demo" element={<BasicDemo />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <DebugOverlay />
      </>
    </Router>
  );
};

export default AppRoutes; 