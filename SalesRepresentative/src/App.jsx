import { Routes, Route } from 'react-router-dom';
import Billing from './pages/Billing';
import DailyReports from './pages/DaillyReports';
import Returns from './pages/Returns';
import CashPayment from './pages/CashPayment';
import CreditArrangement from './pages/CreditArrangement';
import ChequeVerification from './pages/ChequeVerification';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Billing />} />
      <Route path="/billing" element={<Billing />} />
      <Route path="/dailyReports" element={<DailyReports />} />
      <Route path="/returns" element={<Returns />} />
      <Route path="/cash" element={<CashPayment />} />
      <Route path="/credit" element={<CreditArrangement />} />
      <Route path="/cheque" element={<ChequeVerification />} />
    </Routes>
  );
}

export default App;