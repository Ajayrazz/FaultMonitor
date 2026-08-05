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
    <div className="incident-list">
      <div className="incident-list-header">
        <h2>Customer Complaints</h2>
        <span className="incident-count">{complaints.length} total</span>
      </div>
      
      <div className="incident-items">
        {complaints.length === 0 ? (
          <div className="p-4 text-center text-slate-500">No complaints logged.</div>
        ) : (
          complaints.map(complaint => (
            <div key={complaint.id} className={`incident-card ${complaint.status === 'resolved' ? 'resolved' : ''}`}>
              <div className="incident-card-header">
                <div className="flex items-center gap-2">
                  <MessageSquare size={16} className="text-slate-400" />
                  <span className="font-semibold">{complaint.customer_name}</span>
                </div>
                <span className={`confidence-badge ${
                  complaint.status === 'open' ? 'confidence-high' : 
                  complaint.status === 'investigating' ? 'confidence-medium' : 'confidence-low'
                }`}>
                  {complaint.status.toUpperCase()}
                </span>
              </div>
              
              <div className="incident-card-metrics mt-2">
                <div className="metric">
                  <Phone size={14} className="mr-1" />
                  {complaint.phone}
                </div>
                <div className="metric">
                  {formatDistanceToNow(new Date(complaint.created_at))} ago
                </div>
              </div>

              <div className="mt-2 text-sm text-slate-300 flex items-start gap-1">
                <MapPin size={14} className="mt-0.5 shrink-0" />
                <span>{complaint.address_description}</span>
              </div>

              {complaint.status !== 'resolved' && (
                <button 
                  onClick={() => handleResolve(complaint.id)}
                  className="mt-3 w-full bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded py-1.5 text-xs font-medium transition-colors"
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
