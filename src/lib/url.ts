export function getNormalizedBase(): string {
	const raw = import.meta.env.BASE_URL || '/';
	if (raw === '/') return '';
	return raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

export function withBase(path: string): string {
	if (!path) return getNormalizedBase() + '/';
	if (/^(https?:|mailto:|tel:|data:|#)/.test(path)) return path;

	const base = getNormalizedBase();
	const cleanPath = path.startsWith('/') ? path : `/${path}`;

	if (base && (cleanPath === base || cleanPath.startsWith(`${base}/`))) {
		return cleanPath;
	}
	return `${base}${cleanPath}` || '/';
}
