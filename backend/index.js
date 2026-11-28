#!/usr/bin/env node

import app from "./app.js";
import internalCertificate from "./internal/certificate.js";
import internalIpRanges from "./internal/ip_ranges.js";
import { configPath } from "./lib/japka-config.js";
import { global as logger } from "./logger.js";
import { migrateUp } from "./migrate.js";
import { getCompiledSchema } from "./schema/index.js";
import setup from "./setup.js";

const adminPort = Number(process.env.JPM_ADMIN_PORT || process.env.NPM_ADMIN_PORT || 8181);
const japkaAdminPort = Number.isInteger(adminPort) && adminPort > 0 && adminPort <= 65535 ? adminPort : 8181;
const IP_RANGES_FETCH_ENABLED = !configPath && process.env.IP_RANGES_FETCH_ENABLED !== "false";

async function appStart() {
	return migrateUp()
		.then(setup)
		.then(getCompiledSchema)
		.then(() => {
			if (!IP_RANGES_FETCH_ENABLED) {
				logger.info("IP Ranges fetch is disabled by environment variable");
				return;
			}
			logger.info("IP Ranges fetch is enabled");
			return internalIpRanges.fetch().catch((err) => {
				logger.error("IP Ranges fetch failed, continuing anyway:", err.message);
			});
		})
		.then(() => {
			internalCertificate.initTimer();
			if (IP_RANGES_FETCH_ENABLED) {
				internalIpRanges.initTimer();
			}

			const port = configPath ? japkaAdminPort : 3000;
			const server = app.listen(port, () => {
				logger.info(`Backend PID ${process.pid} listening on port ${port} ...`);

				process.on("SIGTERM", () => {
					logger.info(`PID ${process.pid} received SIGTERM`);
					server.close(() => {
						logger.info("Stopping.");
						process.exit(0);
					});
				});
			});
		})
		.catch((err) => {
			logger.error(`Startup Error: ${err.message}`, err);
			setTimeout(appStart, 1000);
		});
}

try {
	appStart();
} catch (err) {
	logger.fatal(err);
	process.exit(1);
}
