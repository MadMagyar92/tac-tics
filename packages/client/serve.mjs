import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import server from "@tac-tics/server";

const directory = dirname(fileURLToPath(import.meta.url));
const appConfigPath = process.env.APP_CONFIG ?? resolve(directory, "../config/app.config.json");
const port = Number(process.env.PORT ?? 3000);

const app = server.createApp({ appConfigPath, onShutdown: () => listener.close() });
app.use("/ui", express.static(join(directory, "public")), express.static(join(directory, "dist")));
const listener = app.listen(port, () => console.log(`tac-tics UI at http://localhost:${port}/ui/`));
