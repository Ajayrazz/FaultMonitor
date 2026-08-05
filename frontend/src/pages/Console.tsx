import React, { useState, useEffect, useCallback } from 'react';
import { fetchIncidents, fetchIncidentById } from '../api/incidents';
import { fetchPoles } from '../api/poles';
import { Incident } from '../types/schema';
import { IncidentDetail as IIncidentDetail } from '../types/api';
import { Pole, PoleState } from '../types/schema';
import { useAdaptivePolling } from '../hooks/useAdaptivePolling';

import { SimulatorPanel } from '../components/SimulatorPanel';
import { IncidentList } from '../components/IncidentList';
import { MapView } from '../components/MapView';
import { IncidentDetail } from '../components/IncidentDetail';
import { WifiOff } from 'lucide-react';

export const Console: React.FC = () => {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IIncidentDetail | null>(null);
  const [poles, setPoles] = useState<Array<Pole & { state?: PoleState }>>([]);

  const loadData = useCallback(async () => {
    // 1. Fetch incidents
    const inc = await fetchIncidents();
    setIncidents(inc);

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

  // Use adaptive polling: 2s active interval if an incident is selected, 5s background otherwise.
  const { status, forceFetch } = useAdaptivePolling(loadData, selectedId ? 2000 : 5000, 2000);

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
      
      <div className="console-main">
        <IncidentList 
          incidents={incidents} 
          selectedId={selectedId} 
          onSelect={setSelectedId} 
        />
        
        <MapView 
          poles={poles} 
          selectedIncident={selectedIncident} 
        />
        
        <IncidentDetail 
          incident={selectedIncident} 
          onUpdate={forceFetch} 
        />
      </div>
    </div>
  );
};
