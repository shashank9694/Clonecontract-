import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard';
import CloneContract from './pages/CloneContract';
import Deployments from './pages/Deployments';
import Upgrade from './pages/Upgrade';
import ContractInteract from './pages/ContractInteract';
import Verify from './pages/Verify';

export default function App() {
  return (
    <div className="min-h-screen bg-dark-900">
      <Navbar />
      <main>
        <Routes>
          <Route path="/"            element={<Landing />} />
          <Route path="/dashboard"   element={<Dashboard />} />
          <Route path="/clone"       element={<CloneContract />} />
          <Route path="/deployments" element={<Deployments />} />
          <Route path="/upgrade"     element={<Upgrade />} />
          <Route path="/interact"    element={<ContractInteract />} />
          <Route path="/verify"      element={<Verify />} />
        </Routes>
      </main>
    </div>
  );
}
