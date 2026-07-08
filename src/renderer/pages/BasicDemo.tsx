import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const BasicDemo: React.FC = () => {
  const [count, setCount] = useState(0);
  
  useEffect(() => {
    console.log('BasicDemo component mounted');
    
    return () => {
      console.log('BasicDemo component unmounted');
    };
  }, []);

  return (
    <div style={{ 
      padding: '20px', 
      maxWidth: '600px', 
      margin: '0 auto',
      fontFamily: 'Arial, sans-serif'
    }}>
      <nav style={{ marginBottom: '12px' }}>
        <Link to="/" style={{ color: '#2196f3', textDecoration: 'none' }}>← Back to Studio</Link>
      </nav>
      <h1 style={{ textAlign: 'center' }}>Basic Demo Component</h1>
      
      <div style={{ 
        backgroundColor: '#f0f0f0', 
        padding: '15px',
        borderRadius: '5px',
        marginBottom: '20px'
      }}>
        <p>This is a simple test component to verify rendering works.</p>
        <p>Count: {count}</p>
      </div>
      
      <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
        <button 
          style={{
            padding: '8px 16px',
            backgroundColor: '#2196f3',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
          onClick={() => setCount(prev => prev + 1)}
        >
          Increment
        </button>
        
        <button 
          style={{
            padding: '8px 16px',
            backgroundColor: '#f44336',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
          onClick={() => setCount(0)}
        >
          Reset
        </button>
      </div>
    </div>
  );
};

export default BasicDemo; 