import { useEffect, useState } from 'react';
import { checkHealth } from './api/client';
import './App.css';

function App() {
  const [health, setHealth] = useState<{ status: string; db: string } | null>(null);

  useEffect(() => {
    const fetchHealth = async () => {
      const data = await checkHealth();
      setHealth(data);
    };

    fetchHealth();
    const interval = setInterval(fetchHealth, 5000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="App" style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
      <h1>KSPDB Fault Localization Console</h1>
      
      <div style={{ marginTop: '1rem' }}>
        <h2>Backend Status</h2>
        {!health ? (
          <span style={{ padding: '0.5rem 1rem', background: '#ccc', borderRadius: '4px' }}>Loading...</span>
        ) : (
          <span
            data-testid="health-badge"
            style={{
              padding: '0.5rem 1rem',
              background: health.status === 'ok' && health.db === 'connected' ? '#4CAF50' : '#F44336',
              color: 'white',
              borderRadius: '4px',
              fontWeight: 'bold'
            }}
          >
            {health.db}
          </span>
        )}
      </div>
    </div>
  );
}

export default App;
