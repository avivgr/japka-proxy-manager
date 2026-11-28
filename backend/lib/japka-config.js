import { spawnSync } from "node:child_process";
import { randomUUID, X509Certificate } from "node:crypto";
import fs from "node:fs";
import { isIPv6 } from "node:net";
import { basename, dirname, join } from "node:path";

export const configPath = process.env.JAPKA_CONFIG;
export const fragmentExtension = "japka.json";
const binary = "/usr/local/bin/japka";
const configDirectories = ["default_host", "proxy_host", "redirection_host", "dead_host", "stream"];
const fragmentName = /^(\d+|site)\.(.+)$/;
const supportedHostTypes = new Set(["proxy_host", "redirection_host", "dead_host"]);

export function hostFragment(type, host) {
	if (type === "default") {
		return host.value === "congratulations" ? {} : { error: "Custom default sites are unavailable in Japka" };
	}
	if (!host.enabled) {
		return {};
	}

	const unsupported = [
		[!supportedHostTypes.has(type), type.replaceAll("_", " ")],
		[host.advanced_config?.trim(), "advanced configuration"],
		[host.access_list_id > 0, "access lists"],
		[
			(host.certificate_id > 0 || host.ssl_forced || host.hsts_enabled) && !host.certificate,
			"host TLS settings require a certificate",
		],
		[host.block_exploits, "Block Common Exploits"],
		[host.caching_enabled, "asset caching"],
		[host.trust_forwarded_proto, "trusted forwarded protocol"],
		[
			host.locations?.some((location) => location.access_list_id > 0 || location.advanced_config?.trim()),
			"location policies",
		],
	];
	const reasons = unsupported.filter(([enabled]) => enabled).map(([, name]) => name);
	if (reasons.length) {
		return { error: `Japka cannot apply: ${reasons.join(", ")}` };
	}

	const action = hostAction(type, host);
	const hosts = host.domain_names.map((name) => ({
		host: name,
		tls: Boolean(host.certificate),
		force_https: Boolean(host.ssl_forced),
		hsts: Boolean(host.hsts_enabled),
		hsts_subdomains: Boolean(host.hsts_subdomains),
		action,
	}));
	let certificates;
	if (host.certificate) {
		const directory = host.certificate.provider === "letsencrypt" ? "/etc/letsencrypt/live" : "/data/custom_ssl";
		const certificate = `${directory}/npm-${host.certificate_id}`;
		certificates = hosts.map(({ host }) => ({
			host,
			cert: `${certificate}/fullchain.pem`,
			key: `${certificate}/privkey.pem`,
		}));
	}
	if (action) {
		return { hosts, certificates };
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
		hosts,
		certificates,
		routes: host.domain_names.flatMap((name) => routes.map((route) => ({ host: name, ...route }))),
	};
}

function hostAction(type, host) {
	if (type === "dead_host") {
		return { type: "not_found" };
	}
	if (type === "redirection_host") {
		const scheme = ["http", "https"].includes(host.forward_scheme) ? `${host.forward_scheme}://` : "";
		return {
			type: "redirect",
			status: Number(host.forward_http_code),
			target: `${scheme}${host.forward_domain_name}`,
			preserve_path: Boolean(host.preserve_path),
		};
	}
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

export function checkUploadedCertificateHosts(certificateId, pem) {
	let published;
	try {
		published = JSON.parse(fs.readFileSync(configPath, "utf8"));
	} catch (error) {
		if (error.code === "ENOENT") {
			return;
		}
		throw error;
	}

	const path = `/data/custom_ssl/npm-${certificateId}/fullchain.pem`;
	let certificate;
	for (const { host, cert } of published.tls?.hosts || []) {
		if (cert === path) {
			certificate ??= new X509Certificate(pem);
			const names = host.startsWith("*.")
				? [`jpm-wildcard-check-a.${host.slice(2)}`, `jpm-wildcard-check-b.${host.slice(2)}`]
				: [host];
			if (names.some((name) => !certificate.checkHost(name, { subject: "never" }))) {
				throw new Error(`Replacement certificate does not cover ${host}`);
			}
		}
	}
}

export function assembleConfig(fragments) {
	const config = {
		routes: fragments.flatMap((fragment) => fragment.routes || []),
		jpm_hosts: fragments.flatMap((fragment) => fragment.hosts || []),
	};
	const hosts = fragments.flatMap((fragment) => fragment.certificates || []);
	if (hosts.length) {
		config.tls = { cert: process.env.TLS_CERT, key: process.env.TLS_KEY, hosts };
	}
	return config;
}

export function migrateConfigFiles(previousConfig, activeConfig = configPath) {
	const root = dirname(activeConfig);
	const previousExtension = basename(previousConfig);
	if (dirname(previousConfig) !== root || !/^[\w-]+\.json$/.test(previousExtension)) {
		throw new Error("JAPKA_PREVIOUS_CONFIG must name a JSON file next to JAPKA_CONFIG");
	}
	if (previousConfig === activeConfig) {
		return;
	}

	const moves = [];
	const previous = fs.lstatSync(previousConfig, { throwIfNoEntry: false });
	if (previous) {
		if (!previous.isFile()) {
			throw new Error("JAPKA_PREVIOUS_CONFIG must be a regular file");
		}
		moves.push([previousConfig, activeConfig]);
	}
	for (const directory of configDirectories) {
		const folder = join(root, directory);
		for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
			const match = fragmentName.exec(entry.name);
			if (!entry.isFile() || !match) {
				continue;
			}
			const [, id, extension] = match;
			if (extension === previousExtension || extension === `${previousExtension}.err`) {
				const errorSuffix = extension.endsWith(".err") ? ".err" : "";
				moves.push([join(folder, entry.name), join(folder, `${id}.${fragmentExtension}${errorSuffix}`)]);
			}
		}
	}

	for (const [, target] of moves) {
		if (fs.lstatSync(target, { throwIfNoEntry: false })) {
			throw new Error(`Cannot migrate Japka configuration because ${target} already exists`);
		}
	}
	for (const [source, target] of moves) {
		fs.renameSync(source, target);
	}
}

export function applyConfig(publish = false) {
	const fragments = [];
	for (const directory of configDirectories) {
		const root = `/data/nginx/${directory}`;
		for (const file of fs.readdirSync(root).filter((name) => fragmentName.exec(name)?.[2] === fragmentExtension)) {
			const fragment = JSON.parse(fs.readFileSync(`${root}/${file}`, "utf8"));
			if (fragment.error) {
				throw new Error(`${directory}/${file}: ${fragment.error}`);
			}
			fragments.push(fragment);
		}
	}

	const candidate = `${dirname(configPath)}/config-${randomUUID()}.json`;
	try {
		writeAtomic(candidate, JSON.stringify(assembleConfig(fragments)));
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
