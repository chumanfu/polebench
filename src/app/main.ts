import { mount } from "svelte";
import App from "./App.svelte";
import "./app.css";
import { startPwaUpdates } from "./lib/pwa-update.js";

const target = document.getElementById("app");
if (!target) throw new Error("PoleBench could not find the app root.");

mount(App, { target });
startPwaUpdates();
