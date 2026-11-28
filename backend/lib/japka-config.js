import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { isIPv6 } from "node:net";
import { dirname } from "node:path";

export const configPath = process.env.JAPKA_CONFIG;
// Keep the on-disk fragment format used by existing deployments.
export const fragmentExtension = "rill.json";
const binary = "/usr/local/bin/japka";

export function hostFragment(type, host) {
	if (type === "default") {
		return host.value === "congratulations" ? {} : { error: "Custom default sites are unavailable in Japka" };
	}
	if (!host.enabled) {
		return {};
	}

	const unsupported = [
		[type !== "proxy_host", type.replaceAll("_", " ")],
		[host.advanced_config?.trim(), "advanced configuration"],
		[host.access_list_id > 0, "access lists"],
		[host.certificate_id > 0 || host.ssl_forced || host.hsts_enabled || host.http2_support, "host TLS settings"],
		[host.block_exploits, "Block Common Exploits"],
		[host.caching_enabled, "asset caching"],
		[host.trust_forwarded_proto, "trusted forwarded protocol"],
		[host.domain_names?.some((name) => name.includes("*")), "wildcard domains"],
		[
			host.locations?.some((location) => location.access_list_id > 0 || location.advanced_config?.trim()),
			"location policies",
		],
	];
	const reasons = unsupported.filter(([enabled]) => enabled).map(([, name]) => name);
	if (reasons.length) {
		return { error: `Japka cannot apply: ${reasons.join(", ")}` };
	}

	const locations = host.locations || [];
	const routes = locations.map((location) => route(location.path, location));
	if (!locations.some(({ path }) => path === "/")) {
		routes.push(route("/", host));
	}
	if (routes.some((route) => route === null)) {
		return {
			error: "Japka requires literal, slash-terminated location prefixes and HTTP(S) upstreams without a path",
		};
	}

	return {
		routes: host.domain_names.flatMap((name) => routes.map((route) => ({ host: name, ...route }))),
	};
}

function route(prefix, { forward_scheme, forward_host, forward_port, forward_path }) {
	if (!/^\/(?:[\w.-]+\/)*$/.test(prefix) || (forward_path && (prefix !== "/" || forward_path !== "/"))) {
		return null;
	}
	const hostname = isIPv6(forward_host) ? `[${forward_host}]` : forward_host;
	if (!["http", "https"].includes(forward_scheme) || !/^(?:[\w.-]+|\[[\da-f:.]+\])$/i.test(hostname)) {
		return null;
	}
	return { prefix, upstreams: [`${forward_scheme}://${hostname}:${forward_port}`] };
}

export function writeAtomic(filename, data) {
	const temporary = `${filename}.${randomUUID()}.tmp`;
	try {
		fs.writeFileSync(temporary, data, { flag: "wx", mode: 0o600 });
		fs.renameSync(temporary, filename);
	} finally {
		fs.rmSync(temporary, { force: true });
	}
}

export function applyConfig(publish = false) {
	const routes = [];
	for (const directory of ["default_host", "proxy_host", "redirection_host", "dead_host", "stream"]) {
		const root = `/data/nginx/${directory}`;
		for (const file of fs.readdirSync(root).filter((name) => /^(?:\d+|site)\.rill\.json$/.test(name))) {
			const fragment = JSON.parse(fs.readFileSync(`${root}/${file}`, "utf8"));
			if (fragment.error) {
				throw new Error(`${directory}/${file}: ${fragment.error}`);
			}
			routes.push(...(fragment.routes || []));
		}
	}

	const candidate = `${dirname(configPath)}/config-${randomUUID()}.json`;
	try {
		writeAtomic(candidate, JSON.stringify({ routes }));
		const result = spawnSync(binary, ["config", "test"], {
			encoding: "utf8",
			env: { ...process.env, JAPKA_CONFIG: candidate },
			timeout: 10000,
		});
		if (result.error || result.status !== 0) {
			throw (
				result.error ||
				new Error(result.stderr.trim() || result.stdout.trim() || "Japka configuration test failed")
			);
		}
		if (publish) {
			fs.renameSync(candidate, configPath);
			signalJapka();
		}
	} finally {
		fs.rmSync(candidate, { force: true });
	}
}

function signalJapka() {
	try {
		const pid = Number(fs.readFileSync("/run/nginx/japka.pid", "utf8"));
		if (Number.isSafeInteger(pid) && pid > 1 && fs.readlinkSync(`/proc/${pid}/exe`) === binary) {
			process.kill(pid, "SIGHUP");
		}
	} catch (error) {
		// A service still starting will read the published file on startup.
		if (error.code !== "ENOENT" && error.code !== "ESRCH") {
			throw error;
		}
	}
}
