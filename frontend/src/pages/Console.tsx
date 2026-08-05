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
  const [activeTab, setActiveTab] = useState<'incidents' | 'complaints'>('incidents');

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
        <div className="w-[320px] bg-slate-900 border-r border-slate-800 flex flex-col h-full shrink-0">
          <div className="flex border-b border-slate-800 p-2 gap-2">
            <button 
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded font-medium text-sm transition-colors ${activeTab === 'incidents' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'}`}
              onClick={() => setActiveTab('incidents')}
            >
              <AlertTriangle size={16} /> Incidents
            </button>
            <button 
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded font-medium text-sm transition-colors ${activeTab === 'complaints' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'}`}
              onClick={() => setActiveTab('complaints')}
            >
              <Users size={16} /> Complaints
            </button>
          </div>
          
          <div className="flex-1 overflow-hidden">
            {activeTab === 'incidents' ? (
              <IncidentList 
                incidents={incidents} 
                selectedId={selectedId} 
                onSelect={setSelectedId} 
              />
            ) : (
              <ComplaintList 
                complaints={complaints}
                onRefresh={forceFetch}
              />
            )}
          </div>
        </div>
        
        <div className="flex-1 flex relative">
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
    </div>
  );
};
