import React from 'react';
import type { Complaint } from '../api/complaints';
import { formatDistanceToNow } from 'date-fns';
import { MessageSquare, MapPin, Phone } from 'lucide-react';
import { updateComplaintStatus } from '../api/complaints';

interface ComplaintListProps {
  complaints: Complaint[];
  onRefresh: () => void;
}

export const ComplaintList: React.FC<ComplaintListProps> = ({ complaints, onRefresh }) => {
  const handleResolve = async (id: number) => {
    try {
      await updateComplaintStatus(id, 'resolved');
      onRefresh();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="sidebar incident-list w-full h-full">
      <div className="sidebar-header">
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>Customer Complaints</h2>
        <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>{complaints.length} total</div>
      </div>
      
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {complaints.length === 0 ? (
          <div className="empty-state">
            <MessageSquare size={48} className="text-slate-500" style={{ opacity: 0.5 }} />
            <div>
              <h3 style={{ marginBottom: '0.5rem' }}>No Complaints</h3>
              <p>All clear on the customer front.</p>
            </div>
          </div>
        ) : (
          complaints.map(complaint => (
            <div key={complaint.id} className="incident-row">
              <div className="incident-row-header">
                <div className="incident-title text-sm">
                  <MessageSquare size={16} className="text-slate-400" />
                  {complaint.customer_name}
                </div>
                <span className={`badge ${
                  complaint.status === 'open' ? 'badge-low' : 
                  complaint.status === 'investigating' ? 'badge-medium' : 'badge-high'
                }`}>
                  {complaint.status}
                </span>
              </div>
              
              <div className="incident-meta">
                <div className="flex items-center gap-1">
                  <Phone size={14} />
                  {complaint.phone}
                </div>
                <div>
                  {formatDistanceToNow(new Date(complaint.created_at))} ago
                </div>
              </div>

              <div className="mt-1 text-sm text-slate-300 flex items-start gap-1">
                <MapPin size={14} className="mt-0.5 shrink-0" />
                <span className="line-clamp-2">{complaint.address_description}</span>
              </div>

              {complaint.status !== 'resolved' && (
                <button 
                  onClick={() => handleResolve(complaint.id)}
                  className="mt-2 w-full bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded py-1.5 text-xs font-medium transition-colors"
                >
                  Mark Resolved
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
