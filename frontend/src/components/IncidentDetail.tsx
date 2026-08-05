import React, { useState } from 'react';
import type { IncidentDetail as IIncidentDetail } from '../types/api';
import { format } from 'date-fns';
import { AlertTriangle, CheckCircle, Clock, Truck, FileText } from 'lucide-react';
import { updateIncidentStatus } from '../api/incidents';
import { IncidentSummary } from './IncidentSummary';

interface Props {
  incident: IIncidentDetail | null;
  onUpdate: () => void;
}

export const IncidentDetail: React.FC<Props> = ({ incident, onUpdate }) => {
  const [loading, setLoading] = useState(false);

  if (!incident) {
    return (
      <div className="sidebar sidebar-right">
        <div className="empty-state">
          <FileText size={48} style={{ opacity: 0.5 }} />
          <p>Select an incident to view details</p>
        </div>
      </div>
    );
  }

  const handleStatusChange = async (status: any) => {
    setLoading(true);
    try {
      await updateIncidentStatus(incident.id, { status, note: `Status updated via UI` });
      onUpdate();
    } catch (err) {
      console.error(err);
      alert('Failed to update status');
    }
    setLoading(false);
  };

  const explainConfidence = () => {
    if (incident.confidence >= 0.8) return 'High confidence: Highly corroborated telemetry.';
    if (incident.confidence >= 0.4) return 'Medium confidence: Partial telemetry or inferred topology.';
    return 'Low confidence: Weak telemetry signals.';
  };

  return (
    <div className="sidebar sidebar-right">
      <div className="sidebar-header">
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>Incident #{incident.id}</h2>
        <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
          {format(new Date(incident.detected_at), 'PPpp')}
        </div>
      </div>

      <div className="detail-content">
        <IncidentSummary incidentId={incident.id} />

        {incident.verification_mismatch && (
          <div className="mismatch-banner">
            <AlertTriangle size={24} />
            <div>
              <strong>Verification Mismatch</strong>
              <p>Resolution claimed, but {incident.still_dark_count} poles remain unpowered according to telemetry.</p>
            </div>
          </div>
        )}

        <div className="detail-section">
          <span className="detail-label">Status</span>
          <span className="detail-value" style={{ textTransform: 'capitalize', fontWeight: 600 }}>
            {incident.status.replace('_', ' ')}
          </span>
        </div>

        <div className="detail-section">
          <span className="detail-label">Fault Type</span>
          <span className="detail-value" style={{ textTransform: 'capitalize' }}>
            {incident.fault_type} Fault
          </span>
        </div>

        <div className="detail-section">
          <span className="detail-label">Confidence</span>
          <span className="detail-value">{explainConfidence()}</span>
        </div>

        <div className="detail-section">
          <span className="detail-label">Impact</span>
          <span className="detail-value">{incident.affected_pole_count} Poles affected</span>
        </div>

        <div className="detail-section">
          <span className="detail-label">Location (Lat, Lon)</span>
          <span className="detail-value">{incident.lat.toFixed(5)}, {incident.lon.toFixed(5)}</span>
        </div>

        {incident.status !== 'closed' && incident.status !== 'verified' && (
          <div className="actions-group" style={{ marginTop: 'auto' }}>
            <h4 style={{ marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Actions</h4>
            {incident.status === 'detected' && (
              <button className="btn btn-outline" onClick={() => handleStatusChange('acknowledged')} disabled={loading}>
                <Clock size={16} /> Acknowledge
              </button>
            )}
            {(incident.status === 'detected' || incident.status === 'acknowledged') && (
              <button className="btn btn-primary" onClick={() => handleStatusChange('crew_assigned')} disabled={loading}>
                <Truck size={16} /> Assign Crew
              </button>
            )}
            {(incident.status === 'detected' || incident.status === 'acknowledged' || incident.status === 'crew_assigned') && (
              <button className="btn btn-success" onClick={() => handleStatusChange('resolved_claimed')} disabled={loading}>
                <CheckCircle size={16} /> Mark Resolved
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
