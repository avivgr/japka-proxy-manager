import * as api from "./base";
import type { ProxyHostExpansion } from "./expansions";
import type { ProxyHost } from "./models";

export async function getProxyHosts(expand?: ProxyHostExpansion[], params = {}): Promise<ProxyHost[]> {
	return await api.get({
		url: "/japka/proxy-hosts",
		params: {
			expand: expand?.join(","),
			...params,
		},
	});
}
