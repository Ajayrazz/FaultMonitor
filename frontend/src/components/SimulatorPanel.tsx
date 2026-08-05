import React, { useState } from 'react';
import { Play, Activity, Wrench, ChevronDown, ChevronUp } from 'lucide-react';
import { triggerFault, triggerNoise, triggerRepair } from '../api/simulator';

interface Props {
  onSimulate: () => void;
}

export const SimulatorPanel: React.FC<Props> = ({ onSimulate }) => {
  const [expanded, setExpanded] = useState(false);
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
      setStatusMsg(`Error: ${err.message}`);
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
      setStatusMsg(`Error: ${err.message}`);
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
      setStatusMsg(`Error: ${err.message}`);
    }
    setLoading(false);
  };

  return (
    <div className="simulator-panel">
      <div className="simulator-header" onClick={() => setExpanded(!expanded)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '600' }}>
          <Activity size={18} className="text-accent-blue" />
          Simulator Controls
        </div>
        {expanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
      </div>
      
      {expanded && (
        <div className="simulator-controls">
          <div className="form-group">
            <label>Target ID (Pole, DT, or Feeder)</label>
            <input 
              className="form-control" 
              value={targetId} 
              onChange={e => setTargetId(e.target.value)} 
              placeholder="e.g. DT-1" 
            />
          </div>
          <div className="form-group">
            <label>Fault Type</label>
            <select className="form-control" value={faultType} onChange={e => setFaultType(e.target.value)}>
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
          
          {statusMsg && <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>{statusMsg}</div>}
        </div>
      )}
    </div>
  );
};
