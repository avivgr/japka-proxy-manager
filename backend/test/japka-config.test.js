import assert from "node:assert/strict";
import { test } from "node:test";
import { hostFragment } from "../lib/japka-config.js";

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
