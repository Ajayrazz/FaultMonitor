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
      <>
        <div className="portal-hero">
          <h1 className="portal-hero-title">Powering Karnataka's Future</h1>
          <p className="portal-hero-subtitle">
            Welcome to the new KSPDB Connect portal. Experience seamless power distribution, track outages, and enjoy our world-class digital services.
          </p>
        </div>
        
        <div className="portal-stats">
          <div className="stat-item">
            <div className="stat-value">99.9%</div>
            <div className="stat-label">Uptime</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">2M+</div>
            <div className="stat-label">Customers</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">24/7</div>
            <div className="stat-label">Support</div>
          </div>
        </div>

        <div className="portal-content">
          <div className="portal-advertisements">
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-dark)', marginBottom: '1rem' }}>
              Latest Updates & Offers
            </h2>
            
            <div className="ad-card">
              <div className="ad-image" style={{ backgroundColor: '#fed7aa', color: '#ea580c' }}>
                <span style={{ fontSize: '3rem' }}>☀️</span>
              </div>
              <div className="ad-content">
                <span className="ad-badge">New Scheme</span>
                <h3 className="ad-title">Solar Rooftop Subsidy 2026</h3>
                <p className="ad-desc">
                  Switch to solar and get up to 40% subsidy on installation. Reduce your electricity bills and help build a greener Karnataka. Apply today through the KSPDB portal!
                </p>
              </div>
            </div>

            <div className="ad-card">
              <div className="ad-image" style={{ backgroundColor: '#bae6fd', color: '#0284c7' }}>
                <span style={{ fontSize: '3rem' }}>🌧️</span>
              </div>
              <div className="ad-content">
                <span className="ad-badge">Advisory</span>
                <h3 className="ad-title">Monsoon Preparedness</h3>
                <p className="ad-desc">
                  Our rapid response teams are on high alert. If you spot sparking lines or fallen poles, please keep a safe distance and report it immediately using the form on this page.
                </p>
              </div>
            </div>
            
            <div className="ad-card">
              <div className="ad-image" style={{ backgroundColor: '#dcfce7', color: '#16a34a' }}>
                <span style={{ fontSize: '3rem' }}>📱</span>
              </div>
              <div className="ad-content">
                <span className="ad-badge">Digital</span>
                <h3 className="ad-title">Download the KSPDB App</h3>
                <p className="ad-desc">
                  Pay your bills, track energy usage, and get real-time outage alerts straight to your phone. Available now on iOS and Android.
                </p>
              </div>
            </div>
          </div>

          <div className="portal-form-container">
            <div className="glass-panel" style={{ width: '100%', maxWidth: '100%', position: 'sticky', top: '100px' }}>
              <div className="panel-header">
                <div className="panel-icon">
                  <AlertTriangle size={32} />
                </div>
                <h2 className="panel-title" style={{ fontSize: '1.25rem' }}>Report a Power Outage</h2>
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
          </div>
        </div>
      </>
    </CustomerLayout>
  );
};
