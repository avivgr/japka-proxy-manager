export const japkaLogPath = process.env.JPM_ACCESS_LOG;

export function isJapkaHostLog(line, domains, channel) {
	try {
		const record = JSON.parse(line);
		return (
			record?.event === "access" &&
			domains.has(record.jpm_host) &&
			(channel === "access" || (typeof record.upstream_error === "string" && record.upstream_error.length > 0))
		);
	} catch (error) {
		if (error instanceof SyntaxError) {
			return false;
		}
		throw error;
	}
}
