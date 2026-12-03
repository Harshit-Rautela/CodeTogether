import { useEffect, useState } from "react";
import { Routes, Route } from "react-router-dom";

import api from "./services/api";
import ProtectedRoute from "./components/ProtectedRoute";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Workspace from "./pages/Workspace";
import Settings from "./pages/Settings";

function PagePlaceholder({ title, description }) {
  return (
    <main className="page-placeholder">
      <h1>{title}</h1>
      <p>{description}</p>
    </main>
  );
}

function HomePage() {
  const [apiStatus, setApiStatus] = useState("Checking connection...");

  useEffect(() => {
    const checkBackend = async () => {
      try {
        const response = await api.get("/health");
        setApiStatus(response.data.message);
      } catch {
        setApiStatus("Unable to connect to the backend.");
      }
    };

    checkBackend();
  }, []);

  return (
    <main className="page-placeholder">
      <h1>CodeTogether</h1>
      <p>A collaborative coding experience starts here.</p>

      <p>
        <strong>Backend status:</strong> {apiStatus}
      </p>
    </main>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />

      <Route path="/login" element={<Login />} />

      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/room/:roomId" element={<Workspace />} />
      </Route>

      <Route
        path="*"
        element={
          <PagePlaceholder
            title="404 - Page Not Found"
            description="The page you're looking for doesn't exist."
          />
        }
      />
    </Routes>
  );
}

export default App;