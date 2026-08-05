import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Console } from './pages/Console';
import { CustomerPortal } from './pages/CustomerPortal';
import { Login } from './pages/Login';

import type { ReactNode } from 'react';

const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const token = localStorage.getItem('token');
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<CustomerPortal />} />
        <Route path="/login" element={<Login />} />
        <Route 
          path="/operator" 
          element={
            <ProtectedRoute>
              <Console />
            </ProtectedRoute>
          } 
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
