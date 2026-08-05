import React, { useState, useEffect } from 'react';
import type { SummaryResponse } from '../api/summary';
import { fetchSummary } from '../api/summary';

interface IncidentSummaryProps {
  incidentId: number;
}

export const IncidentSummary: React.FC<IncidentSummaryProps> = ({ incidentId }) => {
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);

    fetchSummary(incidentId)
      .then((res) => {
        if (mounted) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error('Failed to load incident summary:', err);
        // Fallback to error UI silently handled by our backend normally, 
        // but if network fully fails, just hide the summary or show a local template error
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [incidentId]);

  if (loading) {
    return (
      <div className="incident-summary loading-skeleton">
        <div className="skeleton-line"></div>
        <div className="skeleton-line short"></div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className={`incident-summary ${data.source}`}>
      <div className="summary-header">
        <span className="summary-badge">
          {data.source === 'ai' ? '✨ AI Summary' : '📝 Auto-Summary'}
        </span>
      </div>
      <p className="summary-text">{data.summary}</p>
    </div>
  );
};
