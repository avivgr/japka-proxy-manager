import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { assembleConfig, hostFragment, migrateConfigFiles } from "../lib/japka-config.js";

const proxy = {
	enabled: true,
	domain_names: ["app.example", "alias.example"],
	forward_scheme: "http",
	forward_host: "upstream",
	forward_port: 8000,
};

test("Japka creates routes for each hostname and preserves literal path prefixes", () => {
	const fragment = hostFragment("proxy_host", {
		...proxy,
		locations: [{ path: "/files/", forward_scheme: "https", forward_host: "::1", forward_port: 8443 }],
	});

	assert.deepEqual(fragment.routes, [
		{ host: "app.example", prefix: "/files/", upstreams: ["https://[::1]:8443"] },
		{ host: "app.example", prefix: "/", upstreams: ["http://upstream:8000"] },
		{ host: "alias.example", prefix: "/files/", upstreams: ["https://[::1]:8443"] },
		{ host: "alias.example", prefix: "/", upstreams: ["http://upstream:8000"] },
	]);
});

test("Japka does not generate routes for disabled hosts or unsupported policies", () => {
	assert.deepEqual(hostFragment("proxy_host", { ...proxy, enabled: false }), {});
	assert.match(hostFragment("proxy_host", { ...proxy, access_list_id: 1 }).error, /access lists/);
	assert.match(hostFragment("proxy_host", { ...proxy, ssl_forced: true }).error, /TLS/);
	assert.match(hostFragment("proxy_host", { ...proxy, block_exploits: true }).error, /Block Common Exploits/);
	assert.match(hostFragment("proxy_host", { ...proxy, forward_host: "upstream/base" }).error, /without a path/);
	assert.match(hostFragment("stream", { enabled: true }).error, /stream/);
});

test("Japka attaches a certificate and HTTPS policies to a wildcard host", () => {
	const fragment = hostFragment("proxy_host", {
		...proxy,
		domain_names: ["*.app.example"],
		certificate_id: 4,
		certificate: { id: 4, provider: "letsencrypt" },
		ssl_forced: true,
		hsts_enabled: true,
		hsts_subdomains: true,
	});

	assert.deepEqual(fragment.certificates, [
		{
			host: "*.app.example",
			cert: "/etc/letsencrypt/live/npm-4/fullchain.pem",
			key: "/etc/letsencrypt/live/npm-4/privkey.pem",
		},
	]);
	assert.equal(fragment.routes[0].host, "*.app.example");
	assert.equal(fragment.hosts[0].force_https, true);
	assert.equal(fragment.hosts[0].hsts, true);
	assert.equal(fragment.hosts[0].hsts_subdomains, true);
	assert.deepEqual(assembleConfig([fragment]).tls.hosts, fragment.certificates);
});

test("Japka emits native redirect and 404 actions without upstreams", () => {
	const redirect = hostFragment("redirection_host", {
		enabled: true,
		domain_names: ["redirect.example"],
		forward_scheme: "https",
		forward_http_code: 308,
		forward_domain_name: "target.example",
		preserve_path: true,
	});
	const notFound = hostFragment("dead_host", { enabled: true, domain_names: ["missing.example"] });
	const config = assembleConfig([redirect, notFound]);

	assert.deepEqual(config.routes, []);
	assert.deepEqual(
		config.jpm_hosts.map(({ action }) => action),
		[
			{ type: "redirect", status: 308, target: "https://target.example", preserve_path: true },
			{ type: "not_found" },
		],
	);
});

function configDirectory(test) {
	const root = fs.mkdtempSync(join(tmpdir(), "japka-config-test-"));
	test.after(() => fs.rmSync(root, { recursive: true, force: true }));
	for (const directory of ["default_host", "proxy_host", "redirection_host", "dead_host", "stream"]) {
		fs.mkdirSync(join(root, directory));
	}
	return root;
}

test("Japka migrates published config, host fragments, and error files on startup", (test) => {
	const root = configDirectory(test);
	const previous = join(root, "previous.json");
	const active = join(root, "japka.json");
	const files = [
		["previous.json", "japka.json", '{"routes":[]}'],
		["proxy_host/7.previous.json", "proxy_host/7.japka.json", '{"routes":[{"host":"app.example"}]}'],
		["default_host/site.previous.json", "default_host/site.japka.json", "{}"],
		["stream/2.previous.json.err", "stream/2.japka.json.err", '{"error":"Unsupported"}'],
	];
	for (const [old, , content] of files) {
		fs.writeFileSync(join(root, old), content);
	}
	const other = join(root, "default_host/site.conf");
	fs.writeFileSync(other, "# existing config");

	migrateConfigFiles(previous, active);
	migrateConfigFiles(previous, active);

	for (const [old, current, content] of files) {
		assert.equal(fs.readFileSync(join(root, current), "utf8"), content);
		assert.equal(fs.existsSync(join(root, old)), false);
	}
	assert.equal(fs.readFileSync(other, "utf8"), "# existing config");
});

test("Japka refuses to overwrite a config fragment during migration", (test) => {
	const root = configDirectory(test);
	const previous = join(root, "previous.json");
	const active = join(root, "japka.json");
	fs.writeFileSync(previous, '{"routes":[]}');
	fs.writeFileSync(join(root, "proxy_host/1.previous.json"), '{"routes":[]}');
	fs.writeFileSync(join(root, "proxy_host/1.japka.json"), "{}");

	assert.throws(() => migrateConfigFiles(previous, active), /already exists/);
	assert.equal(fs.existsSync(previous), true);
	assert.equal(fs.existsSync(active), false);
	assert.equal(fs.readFileSync(join(root, "proxy_host/1.japka.json"), "utf8"), "{}");
});
