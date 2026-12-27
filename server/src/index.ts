import { createApp } from "./app.js";
import { setSessionSecret } from "./lib/auth.js";
import { startPoller } from "./lib/cache.js";
import { initDb, loadOrCreateSessionSecret } from "./lib/db.js";

const port = Number(process.env.PORT || 8080);
const dataDir = process.env.DATA_DIR || "/data";

initDb(dataDir);
setSessionSecret(loadOrCreateSessionSecret(dataDir));

const app = createApp();

if (process.env.NODE_ENV !== "test") {
  startPoller();
}

app.listen(port, "0.0.0.0", () => {
  console.log(`lux listening on ${port}`);
});
