import React from 'react';
import type { Incident } from '../types/schema';
import { IncidentRow } from './IncidentRow';
import { ShieldCheck } from 'lucide-react';

interface Props {
  incidents: Incident[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}

export const IncidentList: React.FC<Props> = ({ incidents, selectedId, onSelect }) => {
  return (
    <div className="sidebar incident-list w-full h-full">
      <div className="sidebar-header">
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>Active Incidents</h2>
        <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>{incidents.length} total</div>
      </div>
      
      {incidents.length === 0 ? (
        <div className="empty-state">
          <ShieldCheck size={48} className="text-accent-green" style={{ opacity: 0.5 }} />
          <div>
            <h3 style={{ marginBottom: '0.5rem' }}>All Clear</h3>
            <p>No active grid faults detected.</p>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {incidents.map(incident => (
            <IncidentRow 
              key={incident.id} 
              incident={incident} 
              selected={incident.id === selectedId}
              onClick={() => onSelect(incident.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
