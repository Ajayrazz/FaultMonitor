import React from 'react';
import type { Incident } from '../types/schema';
import { ConfidenceBadge } from './ConfidenceBadge';
import { formatDistanceToNow } from 'date-fns';
import { AlertCircle, Zap, ShieldAlert, ZapOff } from 'lucide-react';

interface Props {
  incident: Incident;
  selected: boolean;
  onClick: () => void;
}

export const IncidentRow: React.FC<Props> = ({ incident, selected, onClick }) => {
  const getIcon = () => {
    switch (incident.fault_type) {
      case 'span': return <ZapOff size={18} className="text-accent-red" />;
      case 'dt': return <ShieldAlert size={18} className="text-accent-red" />;
      case 'feeder': return <Zap size={18} className="text-accent-red" />;
      default: return <AlertCircle size={18} className="text-accent-red" />;
    }
  };

  return (
    <div className={`incident-row ${selected ? 'selected' : ''}`} onClick={onClick}>
      <div className="incident-row-header">
        <div className="incident-title">
          {getIcon()}
          <span style={{ textTransform: 'capitalize' }}>{incident.fault_type} Fault</span>
        </div>
        <ConfidenceBadge confidence={incident.confidence} />
      </div>
      
      <div className="incident-meta">
        <span>{incident.affected_pole_count} poles affected</span>
        <span>{incident.topology_basis === 'inferred' ? 'Inferred' : 'Recorded'} Topology</span>
      </div>
      
      <div className="incident-meta">
        <span style={{ textTransform: 'capitalize', color: 'var(--text-primary)' }}>{incident.status.replace('_', ' ')}</span>
        <span>{formatDistanceToNow(new Date(incident.detected_at), { addSuffix: true })}</span>
      </div>
    </div>
  );
};
