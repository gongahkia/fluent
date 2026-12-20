// options page = the existing React app (saved words, flashcards, settings), on the extension's own storage
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "@/App.jsx"
import { AuthProvider } from "@/contexts/AuthContext"
import "@fontsource-variable/atkinson-hyperlegible-next" // bundled: no font requests to third parties
window.kuromojin = { ...window.kuromojin, dicPath: "/kuromoji-dict/" } // root-relative: kuromoji path.join()s it, which mangles chrome-extension:// URLs

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>
)
