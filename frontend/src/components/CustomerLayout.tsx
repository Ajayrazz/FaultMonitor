import React from 'react';
import { Zap } from 'lucide-react';

interface CustomerLayoutProps {
  children: React.ReactNode;
}

export const CustomerLayout: React.FC<CustomerLayoutProps> = ({ children }) => {
  return (
    <div className="customer-layout">
      <header className="customer-header">
        <a href="/" className="brand-logo">
          <Zap size={24} />
          <span>KSPDB Connect</span>
        </a>
        
        <nav className="header-nav">
          <a href="/login">Operator Login &rarr;</a>
        </nav>
      </header>
      
      <main className="customer-main">
        {children}
      </main>

      <footer className="customer-footer">
        <p>&copy; {new Date().getFullYear()} Karnataka State Power Distribution Board. All rights reserved.</p>
        <p style={{ marginTop: '0.5rem', opacity: 0.7 }}>Report outages safely and quickly.</p>
      </footer>
    </div>
  );
};
