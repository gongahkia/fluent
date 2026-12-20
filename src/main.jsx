import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "./App.jsx"
import { AuthProvider } from "./contexts/AuthContext"
import { initializeFonts } from "./utils/fontLoader"

// Initialize fonts from config before rendering
initializeFonts()

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>
)
