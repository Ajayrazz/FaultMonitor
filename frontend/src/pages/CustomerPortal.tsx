import { useState } from 'react';
import { submitComplaint } from '../api/complaints';
import { AlertTriangle, MapPin, Phone, User, CheckCircle2 } from 'lucide-react';
import { CustomerLayout } from '../components/CustomerLayout';

export const CustomerPortal = () => {
  const [formData, setFormData] = useState({
    customer_name: '',
    phone: '',
    address_description: ''
  });
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('submitting');
    try {
      await submitComplaint(formData);
      setStatus('success');
      setFormData({ customer_name: '', phone: '', address_description: '' });
    } catch (err) {
      setStatus('error');
    }
  };

  return (
    <CustomerLayout>
      <div className="glass-panel">
        
        <div className="panel-header">
          <div className="panel-icon">
            <AlertTriangle size={32} />
          </div>
          <h1 className="panel-title">Report a Power Outage</h1>
          <p className="panel-subtitle">
            Log a complaint directly with KSPDB. Our response team will investigate the issue and dispatch a crew if necessary.
          </p>
        </div>

        {status === 'success' ? (
          <div className="success-state">
            <CheckCircle2 className="success-icon" />
            <h3 className="success-title">Complaint Logged</h3>
            <p className="panel-subtitle">
              Thank you for reporting. Our operator has received your complaint.
            </p>
            <button 
              onClick={() => setStatus('idle')}
              className="reset-btn"
            >
              Report another issue
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {status === 'error' && (
              <div className="alert-error">
                Failed to submit complaint. Please try again.
              </div>
            )}
            
            <div className="input-group">
              <label>Full Name</label>
              <div className="input-icon-wrapper">
                <User size={18} />
                <input
                  type="text"
                  required
                  value={formData.customer_name}
                  onChange={(e) => setFormData(p => ({ ...p, customer_name: e.target.value }))}
                  className="input-field"
                  placeholder="John Doe"
                />
              </div>
            </div>

            <div className="input-group">
              <label>Phone Number</label>
              <div className="input-icon-wrapper">
                <Phone size={18} />
                <input
                  type="tel"
                  required
                  value={formData.phone}
                  onChange={(e) => setFormData(p => ({ ...p, phone: e.target.value }))}
                  className="input-field"
                  placeholder="+91 98765 43210"
                />
              </div>
            </div>

            <div className="input-group">
              <label>Location / Description</label>
              <div className="input-icon-wrapper">
                <MapPin size={18} />
                <textarea
                  required
                  rows={3}
                  value={formData.address_description}
                  onChange={(e) => setFormData(p => ({ ...p, address_description: e.target.value }))}
                  className="input-field"
                  placeholder="Street address, nearest landmark, and description..."
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={status === 'submitting'}
              className="submit-btn"
            >
              {status === 'submitting' ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </form>
        )}
      </div>
    </CustomerLayout>
  );
};
