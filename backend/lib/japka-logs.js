export const japkaLogPath = process.env.JPM_ACCESS_LOG;

function matchingDomain(hostname, domains) {
	if (typeof hostname !== "string") {
		return;
	}
	const host = hostname.toLowerCase();
	if (domains.has(host)) {
		return host;
	}
	for (let dot = host.indexOf("."); dot > 0; dot = host.indexOf(".", dot + 1)) {
		const wildcard = `*${host.slice(dot)}`;
		if (domains.has(wildcard)) {
			return wildcard;
		}
	}
}

export function isJapkaHostLog(line, domains, channel, activeDomains = domains) {
	try {
		const record = JSON.parse(line);
		if (record?.event !== "access") {
			return false;
		}
		const legacy = Object.hasOwn(record, "jpm_host");
		const domain = legacy ? record.jpm_host : matchingDomain(record.host, activeDomains);
		const failed = legacy
			? typeof record.upstream_error === "string" && record.upstream_error.length > 0
			: record.status >= 500 && record.status < 600;
		return domains.has(domain) && (channel === "access" || failed);
	} catch (error) {
		if (error instanceof SyntaxError) {
			return false;
		}
		throw error;
	}
}
