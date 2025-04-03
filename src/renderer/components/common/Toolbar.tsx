import React from 'react';
import './Toolbar.css';

interface ToolbarProps {
  children: React.ReactNode;
  className?: string;
}

const Toolbar: React.FC<ToolbarProps> = ({ children, className = '' }) => {
  return (
    <div className={`toolbar ${className}`}>
      {children}
    </div>
  );
};

export default Toolbar; 