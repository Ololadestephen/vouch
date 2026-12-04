FROM node:22-slim AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/agent/package.json apps/agent/
COPY apps/web/package.json apps/web/
COPY packages/client/package.json packages/client/
RUN pnpm install --frozen-lockfile --filter @vouch/agent...
COPY apps/agent apps/agent
RUN pnpm --filter @vouch/agent build
RUN pnpm --filter @vouch/agent deploy --prod /out

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out/node_modules node_modules
COPY --from=build /repo/apps/agent/dist dist
COPY --from=build /repo/apps/agent/package.json package.json
EXPOSE 4021
CMD ["node", "dist/index.js"]
