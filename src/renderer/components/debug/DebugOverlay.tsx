import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

interface DebugInfo {
  route: string;
  componentLoaded: boolean;
  timestamp: string;
  windowSize: string;
  renderCount: number;
}

const DebugOverlay: React.FC = () => {
  const location = useLocation();
  // Hidden by default — it's a dev tool; Ctrl+D shows it.
  const [isVisible, setIsVisible] = useState(false);
  const [debugInfo, setDebugInfo] = useState<DebugInfo>({
    route: '',
    componentLoaded: false,
    timestamp: '',
    windowSize: '',
    renderCount: 0
  });
  // A ref, not state: counting renders with setState inside an effect that
  // depends on the count is a setState loop ("Maximum update depth exceeded").
  const renderCountRef = useRef(0);

  // Update debug info when the route changes
  useEffect(() => {
    renderCountRef.current += 1;
    setDebugInfo({
      route: location.pathname,
      componentLoaded: true,
      timestamp: new Date().toISOString(),
      windowSize: `${window.innerWidth}x${window.innerHeight}`,
      renderCount: renderCountRef.current
    });

    console.log('DebugOverlay: Route changed to', location.pathname);
  }, [location.pathname]);

  // Add keyboard shortcut to toggle visibility (Ctrl+D)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'd') {
        e.preventDefault();
        setIsVisible(prev => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (!isVisible) return null;

  return (
    <div style={{
      position: 'fixed',
      bottom: '10px',
      right: '10px',
      backgroundColor: 'rgba(0, 0, 0, 0.7)',
      color: '#fff',
      padding: '10px',
      borderRadius: '5px',
      fontFamily: 'monospace',
      fontSize: '12px',
      zIndex: 9999,
      maxWidth: '300px',
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)'
    }}>
      <div style={{ marginBottom: '5px', borderBottom: '1px solid #aaa', paddingBottom: '5px' }}>
        Debug Info (Ctrl+D to toggle)
      </div>
      <div>
        <div>Route: {debugInfo.route}</div>
        <div>Component Loaded: {debugInfo.componentLoaded ? 'Yes' : 'No'}</div>
        <div>Time: {debugInfo.timestamp}</div>
        <div>Window: {debugInfo.windowSize}</div>
        <div>Renders: {debugInfo.renderCount}</div>
      </div>
    </div>
  );
};

export default DebugOverlay; 