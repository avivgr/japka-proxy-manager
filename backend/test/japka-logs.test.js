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

test("Stock Japka records use the exact host or most specific active wildcard", () => {
	const broad = new Set(["*.example.com"]);
	const specific = new Set(["*.app.example.com"]);
	const exact = new Set(["exact.app.example.com"]);
	const active = new Set([...broad, ...specific, ...exact]);
	const record = (host, status) => JSON.stringify({ event: "access", host, status });
	assert.equal(isJapkaHostLog(record("EXACT.app.example.com", 200), exact, "access", active), true);
	assert.equal(isJapkaHostLog(record("exact.app.example.com", 502), specific, "error", active), false);
	assert.equal(isJapkaHostLog(record("child.app.example.com", 502), specific, "error", active), true);
	assert.equal(isJapkaHostLog(record("child.app.example.com", 502), broad, "error", active), false);
	assert.equal(isJapkaHostLog(record("child.app.example.com", 404), specific, "error", active), false);
});
