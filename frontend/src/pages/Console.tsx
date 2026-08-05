import React, { useState, useEffect, useCallback } from 'react';
import { fetchIncidents, fetchIncidentById } from '../api/incidents';
import { fetchPoles } from '../api/poles';
import type { Incident } from '../types/schema';
import type { IncidentDetail as IIncidentDetail } from '../types/api';
import type { Pole, PoleState } from '../types/schema';
import { useAdaptivePolling } from '../hooks/useAdaptivePolling';

import { SimulatorPanel } from '../components/SimulatorPanel';
import { IncidentList } from '../components/IncidentList';
import { MapView } from '../components/MapView';
import { IncidentDetail } from '../components/IncidentDetail';
import { ComplaintList } from '../components/ComplaintList';
import { WifiOff, AlertTriangle, Users } from 'lucide-react';
import { fetchComplaints } from '../api/complaints';
import type { Complaint } from '../api/complaints';

export const Console: React.FC = () => {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IIncidentDetail | null>(null);
  const [poles, setPoles] = useState<Array<Pole & { state?: PoleState }>>([]);

  const loadData = useCallback(async () => {
    // 1. Fetch incidents
    const inc = await fetchIncidents();
    setIncidents(inc);

    // Fetch complaints
    const comps = await fetchComplaints();
    setComplaints(comps);

    // 2. Fetch map poles
    const pls = await fetchPoles();
    setPoles(pls);

    // 3. Fetch selected incident details
    if (selectedId) {
      const detail = await fetchIncidentById(selectedId);
      setSelectedIncident(detail);
    } else {
      setSelectedIncident(null);
    }
  }, [selectedId]);

  const { status, forceFetch } = useAdaptivePolling(loadData, selectedId ? 2000 : 5000);

  // Initial load
  useEffect(() => {
    loadData().catch(console.error);
  }, [loadData]);

  return (
    <div className="console-layout">
      {status === 'reconnecting' && (
        <div className="reconnecting-banner">
          <WifiOff size={16} /> Reconnecting to server...
        </div>
      )}
      <SimulatorPanel onSimulate={forceFetch} />
      
      <div className="console-main flex">
        <div className="sidebar" style={{ width: '350px', flexShrink: 0 }}>
          <div style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertTriangle size={16} /> Incidents
          </div>
          
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <IncidentList 
              incidents={incidents} 
              selectedId={selectedId} 
              onSelect={setSelectedId} 
            />
          </div>
        </div>
        
        <div className="flex-1 flex relative">
          <MapView 
            poles={poles} 
            selectedIncident={selectedIncident} 
          />

          <div style={{
            position: 'absolute',
            top: '50%',
            right: selectedIncident ? '370px' : '20px',
            transform: 'translateY(-50%)',
            width: '320px',
            maxHeight: '70vh',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: 'var(--bg-secondary)',
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
            border: '1px solid var(--border-color)',
            overflow: 'hidden',
            zIndex: 1000,
            transition: 'right 0.3s ease'
          }}>
            <ComplaintList 
              complaints={complaints}
              onRefresh={forceFetch}
            />
          </div>
          
          <IncidentDetail 
            incident={selectedIncident} 
            onUpdate={forceFetch} 
          />
        </div>
      </div>
    </div>
  );
};
