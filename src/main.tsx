import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";
import { registerShell } from "./registerShell.ts";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if(document.readyState==="complete") registerShell();
else window.addEventListener("load",registerShell,{once:true});
