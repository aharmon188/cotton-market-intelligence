import React from "react";
import { createRoot } from "react-dom/client";
import { configureAuth } from "./assistant/auth";
import "@arcgis/core/assets/esri/themes/light/main.css";
import "./style.css";
import App from "./App";

configureAuth();
createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
