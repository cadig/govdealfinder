import { Route, Routes } from "react-router-dom";
import { HomePage } from "./pages/Home";
import { ConfirmPage } from "./pages/Confirm";
import { UnsubscribePage } from "./pages/Unsubscribe";

export function App() {
  return (
    <div className="app">
      <header className="app-header">
        <span className="app-header__logo">GovDealFinder</span>
      </header>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/confirm" element={<ConfirmPage />} />
        <Route path="/unsubscribe" element={<UnsubscribePage />} />
      </Routes>
    </div>
  );
}
