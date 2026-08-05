import React from 'react';
import type { Complaint } from '../api/complaints';
import { formatDistanceToNow } from 'date-fns';
import { MessageSquare, MapPin, Phone, CheckCircle } from 'lucide-react';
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
    <div className="sidebar complaints-panel-container">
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
            <div key={complaint.id} className="complaint-card">
              <div className="complaint-card-header">
                <div className="complaint-card-title">
                  <MessageSquare size={16} color="var(--text-secondary)" />
                  {complaint.customer_name}
                </div>
                <span className={`badge ${
                  complaint.status === 'open' ? 'badge-low' : 
                  complaint.status === 'investigating' ? 'badge-medium' : 'badge-high'
                }`}>
                  {complaint.status}
                </span>
              </div>
              
              <div className="complaint-card-meta">
                <div className="complaint-card-phone">
                  <Phone size={14} />
                  {complaint.phone}
                </div>
                <div>
                  {formatDistanceToNow(new Date(complaint.created_at))} ago
                </div>
              </div>

              <div className="complaint-card-address">
                <MapPin size={14} style={{ flexShrink: 0, marginTop: '2px', color: 'var(--text-secondary)' }} />
                <span>{complaint.address_description}</span>
              </div>

              {complaint.status !== 'resolved' && (
                <button 
                  onClick={() => handleResolve(complaint.id)}
                  className="btn-resolve"
                >
                  <CheckCircle size={14} />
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
