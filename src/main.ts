import { loadConfig } from "./config.ts";
import { serve } from "./server.ts";

const cfg = loadConfig();
const running = await serve({
  port: cfg.port,
  host: cfg.host,
  dbPath: cfg.dbPath,
  app: {
    allowedOrigins: cfg.allowedOrigins,
    uploadDir: cfg.uploadDir,
    instagram: cfg.instagram,
    hsts: cfg.hsts,
    log: (line) => console.log(line),
  },
});
console.log(`pawfolio listening on http://${cfg.host}:${running.port} (instagram ${cfg.instagram ? "on" : "off"})`);

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    console.log(`${sig}: shutting down`);
    running.stop().then(() => process.exit(0));
  });
}
