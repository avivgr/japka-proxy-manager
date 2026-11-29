import assert from "node:assert/strict";
import { test } from "node:test";
import { isJapkaHostLog } from "../lib/japka-logs.js";

const domains = new Set(["example.com", "*.app.example.com"]);
const entry = {
	event: "access",
	host: "child.app.example.com",
	jpm_host: "*.app.example.com",
	status: 502,
	upstream_error: "invalid peer certificate: UnknownIssuer",
};

test("Japka log selection uses the virtual host matched by the engine", () => {
	assert.equal(isJapkaHostLog(JSON.stringify(entry), domains, "access"), true);
	assert.equal(isJapkaHostLog(JSON.stringify({ ...entry, jpm_host: entry.host }), domains, "access"), false);
	assert.equal(isJapkaHostLog(JSON.stringify({ ...entry, jpm_host: null }), domains, "access"), false);
	assert.equal(isJapkaHostLog("partial JSON", domains, "access"), false);
});

test("Japka error view shows transport failures separately from upstream responses", () => {
	assert.equal(isJapkaHostLog(JSON.stringify(entry), domains, "error"), true);
	assert.equal(isJapkaHostLog(JSON.stringify({ ...entry, upstream_error: null }), domains, "error"), false);
	assert.equal(isJapkaHostLog(JSON.stringify({ ...entry, upstream_error: null }), domains, "access"), true);
});
