// Path: src/main.tsx   Change type: NEW
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { applyTheme, storedTheme } from "./lib/themes";
import "./styles.css";

applyTheme(storedTheme());
registerSW({ immediate: true });

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
