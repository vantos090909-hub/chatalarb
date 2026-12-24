import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/cairo/400.css";
import "@fontsource/cairo/500.css";
import "@fontsource/cairo/700.css";
import "@fontsource/tajawal/400.css";
import "@fontsource/tajawal/500.css";
import "@fontsource/tajawal/700.css";
import "@fontsource/amiri/400.css";
import "@fontsource/amiri/700.css";
import "@fontsource/noto-naskh-arabic/400.css";
import "@fontsource/noto-naskh-arabic/500.css";
import "@fontsource/noto-naskh-arabic/700.css";
import "@fontsource-variable/reem-kufi";
import "./index.css";
import { App } from "./App";
import { Splash } from "./ui/Splash";
import { registerServiceWorker } from "./lib/install";
import { showApp } from "./lib/site";
import { applyTextLook } from "./lib/textLook";

applyTextLook();
showApp();
registerServiceWorker();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    <Splash />
  </React.StrictMode>
);
