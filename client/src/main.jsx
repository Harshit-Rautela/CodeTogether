
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { EditorSettingsProvider } from "./context/EditorSettingsContext.jsx";

import "./index.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <EditorSettingsProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </EditorSettingsProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>
);
