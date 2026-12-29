import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// After a deploy the first visit still opens the stored version. Once the new one has taken over, reload once,
// but only right after opening and before anyone typed: a session being logged is never interrupted.
if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
  let typed = false;
  addEventListener("input", () => { typed = true; }, { once: true });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!typed && performance.now() < 30_000) location.reload();
  }, { once: true });
}

createRoot(document.getElementById("root")!).render(<App />);
