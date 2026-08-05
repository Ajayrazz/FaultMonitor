import React, { useState } from 'react';
import { Play, Activity, Wrench } from 'lucide-react';
import { triggerFault, triggerNoise, triggerRepair } from '../api/simulator';

interface Props {
  onSimulate: () => void;
}

export const SimulatorPanel: React.FC<Props> = ({ onSimulate }) => {
  const [targetId, setTargetId] = useState('DT-1');
  const [faultType, setFaultType] = useState('span');
  const [statusMsg, setStatusMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleTriggerFault = async () => {
    setLoading(true);
    setStatusMsg('');
    try {
      await triggerFault(faultType, targetId);
      setStatusMsg(`Successfully injected ${faultType} fault on ${targetId}`);
      onSimulate();
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message;
      setStatusMsg(`Error: ${msg}`);
    }
    setLoading(false);
  };

  const handleTriggerNoise = async () => {
    setLoading(true);
    setStatusMsg('');
    try {
      await triggerNoise('dead_sensor', targetId);
      setStatusMsg(`Successfully injected dead_sensor noise on ${targetId}`);
      onSimulate();
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message;
      setStatusMsg(`Error: ${msg}`);
    }
    setLoading(false);
  };

  const handleRepair = async () => {
    setLoading(true);
    setStatusMsg('');
    try {
      await triggerRepair(targetId);
      setStatusMsg(`Successfully triggered repair on ${targetId}`);
      onSimulate();
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message;
      setStatusMsg(`Error: ${msg}`);
    }
    setLoading(false);
  };

  return (
    <div className="simulator-panel" style={{ borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--bg-secondary)' }}>
      <div className="simulator-header" style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', gap: '0.5rem', fontWeight: '600', marginBottom: '0.5rem', cursor: 'default' }}>
        <Activity size={18} className="text-accent-blue" />
        Simulator Controls
      </div>
      
      <div className="simulator-controls" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Target ID (Pole, DT, or Feeder)</label>
          <input 
            className="form-control" 
            style={{ minWidth: '200px' }}
            value={targetId} 
            onChange={e => setTargetId(e.target.value)} 
            placeholder="e.g. DT-1" 
          />
        </div>
        <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Fault Type</label>
          <select className="form-control" style={{ minWidth: '150px' }} value={faultType} onChange={e => setFaultType(e.target.value)}>
            <option value="span">Span</option>
            <option value="dt">DT</option>
            <option value="feeder">Feeder</option>
          </select>
        </div>
        
        <button className="btn btn-danger" onClick={handleTriggerFault} disabled={loading}>
          <Play size={16} /> Inject Fault
        </button>
        
        <button className="btn btn-outline" onClick={handleTriggerNoise} disabled={loading}>
          <Activity size={16} /> Inject Dead Sensor
        </button>
        
        <button className="btn btn-success" onClick={handleRepair} disabled={loading}>
          <Wrench size={16} /> Repair Target
        </button>
        
        {statusMsg && <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', alignSelf: 'center', marginLeft: 'auto' }}>{statusMsg}</div>}
      </div>
    </div>
  );
};
