import { env } from "./env.js"
import { buildServer } from "./server/index.js"
import { getStatus } from "./valhalla/index.js"

// Loop generation routes every candidate through Valhalla, so there is no
// useful degraded mode without it. Check once at boot to put the fix in the
// log, but keep serving `/health` so the failure is visible.
try {
  await getStatus()
} catch {
  console.warn(
    "Valhalla is unavailable. Routing requests will fail until it is running."
  )
  console.warn("Start the local graph with: pnpm valhalla:up")
}

const app = buildServer()

const server = app.listen(env.port, env.host)
server.once("listening", () => {
  const address = server.address()
  const port = address && typeof address === "object" ? address.port : env.port
  console.log(`Route engine listening on http://${env.host}:${port}`)
})

server.on("error", (error) => {
  console.error(`Route engine could not start: ${error.message}`)
  process.exit(1)
})

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
  })
}
