import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "./App.jsx"
import { AuthProvider } from "./contexts/AuthContext"
import "@fontsource-variable/atkinson-hyperlegible-next" // bundled: no font requests to third parties

// kuromojin reads its dictionary location from this global in browsers (served by the kuromoji-dict Vite plugin)
window.kuromojin = { ...window.kuromojin, dicPath: `${import.meta.env.BASE_URL.replace(/\/$/, "")}${__KUROMOJI_DICT_URL__}` }

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>
)
