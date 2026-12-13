import * as React from "react";
import * as ReactDOM from "react-dom/client";
import "@repo/ui/styles.css";
import "./i18n/config.js";
import { App } from "./App.js";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element #root not found");
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
