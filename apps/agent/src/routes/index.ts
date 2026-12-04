import type { Hono } from "hono";
import { registerPriceRoute } from "./price.js";
import { registerSignalRoute } from "./signal.js";
import { registerTachiRoutes } from "./tachi.js";
import type { AnswerRouteDeps } from "./shared.js";

export { PRICE_ATOMIC_HEADER, RECEIPT_ID_HEADER } from "./shared.js";
export type { TachiRouteDeps } from "../chains/tachi/middleware.js";

export function registerAnswerRoutes(app: Hono, deps: AnswerRouteDeps): void {
  registerPriceRoute(app, deps);
  registerSignalRoute(app, deps);
  registerTachiRoutes(app, deps);
}
