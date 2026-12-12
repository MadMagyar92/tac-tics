import express from "express";
import { AppScope } from "@tac-tics/api-aw";
import { actionRouter, definitionRouter, objectRouter } from "@tac-tics/app";
import { ACTION_ROUTES, AWActionServiceImpl, AWDefinitionServiceImpl, AWObjectServiceImpl, OBJECT_ROUTES, PASSIVE_ROUTES } from "@tac-tics/app-aw";

export type AppOptions = {
  appConfigPath: string;
};

export function createApp({ appConfigPath }: AppOptions) {
  const app = express();
  const definitionService = new AWDefinitionServiceImpl(appConfigPath);
  const objectService = new AWObjectServiceImpl(appConfigPath);
  const actionService = new AWActionServiceImpl(objectService, definitionService);

  for (const action of ACTION_ROUTES.filter(({ scope }) => scope === undefined)) {
    app.use(`/action/${action.name}`, actionRouter(objectService, actionService, action, PASSIVE_ROUTES));
  }
  for (const route of OBJECT_ROUTES) {
    app.use(`/${route.scope}`, objectRouter(objectService, route, actionService, ACTION_ROUTES, PASSIVE_ROUTES));
  }
  app.use("/definition", definitionRouter(definitionService, Object.values(AppScope)));

  return app;
}
