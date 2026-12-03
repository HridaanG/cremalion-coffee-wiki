import path from 'node:path';
import {
	loadAllWikiEntries,
	readProseOrFallback,
	writeJsonIfChanged,
} from './wikiDb.mjs';

export const WEEKLY_PROMPTS = [
	{
		id: 'varietal',
		question: 'Name a specialty coffee varietal or species',
		hint: 'Think beyond the supermarket bag — heirloom, hybrid, or wild Coffea lineage.',
	},
	{
		id: 'processing',
		question: 'Name a coffee processing or fermentation method',
		hint: 'How cherry fruit and mucilage are transformed before green milling.',
	},
	{
		id: 'brewing-science',
		question: 'Name a manual coffee brewer or extraction concept',
		hint: 'Immersion, flat-bottom, conical, zero-bypass, or water chemistry.',
	},
	{
		id: 'rare-cultivar-ferment',
		question: 'Name an ultra-rare coffee cultivar or experimental fermentation',
		hint: 'Careful of the obvious competition-lot trap — reach deeper into the lab.',
	},
	{
		id: 'classic-varietal-brewer',
		question: 'Name a classic coffee varietal or pour-over brewer',
		hint: 'Foundational cultivars and iconic benchtop drippers.',
	},
];

const CATEGORY_PREFIX = {
	varietals: 'VAR',
	processing: 'PRO',
	brewing: 'BRW',
	science: 'SCI',
	origins: 'ORG',
	roasters: 'RST',
	notes: 'NOT',
};

function buildCatalogMap(resolvedEntries) {
	const grouped = new Map();
	for (const entry of resolvedEntries) {
		if (entry.slug === 'index' || entry.slug === 'play') continue;
		const cat = entry.category || 'varietals';
		let list = grouped.get(cat);
		if (!list) {
			list = [];
			grouped.set(cat, list);
		}
		list.push(entry);
	}
	const catalog = {};
	for (const [cat, list] of grouped.entries()) {
		list.sort((a, b) => String(a.title || a.slug).localeCompare(String(b.title || b.slug)));
		const prefix = CATEGORY_PREFIX[cat] || 'ENT';
		list.forEach((item, idx) => {
			catalog[item.slug] = `${prefix}-${String(idx + 1).padStart(2, '0')}`;
		});
	}
	return catalog;
}

function slugToUrl(slug) {
	if (slug === 'index') return '/';
	return `/${slug}/`;
}

function stripCodeBlocks(markdown) {
	return markdown
		.replace(/```[\s\S]*?```/g, '')
		.replace(/~~~[\s\S]*?~~~/g, '')
		.replace(/`[^`\n]+`/g, '');
}

function extractSummary(entry, body) {
	if (typeof entry.description === 'string' && entry.description.trim()) {
		return entry.description.trim();
	}
	const clean = stripCodeBlocks(body)
		.replace(/^import\s+.*$/gm, '')
		.replace(/^export\s+.*$/gm, '')
		.replace(/^#{1,6}\s+.*$/gm, '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/[*_~>-]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return clean.length > 180 ? `${clean.slice(0, 177).trim()}...` : clean;
}

function resolveLinkToSlug(rawHref, sourceRelPath, validSlugs) {
	if (!rawHref) return null;
	const href = rawHref.trim().replace(/^<|>$/g, '').split(/\s+/)[0];
	if (
		!href ||
		href.startsWith('#') ||
		/^(https?:|mailto:|tel:|javascript:|data:)/i.test(href)
	) {
		return null;
	}

	const withoutQueryHash = href.split('#')[0].split('?')[0];
	if (!withoutQueryHash) return null;

	let candidate;
	if (withoutQueryHash.startsWith('/')) {
		candidate = withoutQueryHash.slice(1);
	} else {
		const sourceDir = path.posix.dirname(sourceRelPath);
		candidate = path.posix.normalize(
			sourceDir === '.' ? withoutQueryHash : path.posix.join(sourceDir, withoutQueryHash)
		);
	}

	candidate = candidate.replace(/^\.\//, '').replace(/\/+$/, '');
	candidate = candidate.replace(/\.(md|mdx)$/i, '');
	if (candidate.endsWith('/index')) {
		candidate = candidate.slice(0, -'/index'.length);
	}
	if (!candidate) candidate = 'index';

	if (validSlugs.has(candidate)) {
		return candidate;
	}
	return null;
}

function extractInternalLinks(body, sourceRelPath, validSlugs) {
	const cleaned = stripCodeBlocks(body);
	const targets = new Set();

	const mdLinkRegex = /(?<!!)\[[^\]]+\]\(([^)]+)\)/g;
	for (const match of cleaned.matchAll(mdLinkRegex)) {
		const resolved = resolveLinkToSlug(match[1], sourceRelPath, validSlugs);
		if (resolved) targets.add(resolved);
	}

	const htmlLinkRegex = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
	for (const match of cleaned.matchAll(htmlLinkRegex)) {
		const resolved = resolveLinkToSlug(match[1], sourceRelPath, validSlugs);
		if (resolved) targets.add(resolved);
	}

	return Array.from(targets);
}

/**
 * Generates backlinks.json (spoiler-free) and cremalion-pool.json from preloaded SQLite+Markdown records.
 */
export function syncArtifactsFromEntries(projectRoot, resolvedEntries) {
	const verifiedEntries = resolvedEntries.filter(
		(entry) => Number(entry.verified ?? 1) === 1
	);
	const dataRoot = path.join(projectRoot, 'src', 'data');
	const validSlugs = new Set(verifiedEntries.map((entry) => entry.slug));
	const catalogMap = buildCatalogMap(verifiedEntries);

	/** @type {Record<string, Array<{ slug: string; url: string; title: string; category: string | null; catalog_code: string }>>} */
	const backlinks = {};
	for (const slug of validSlugs) {
		backlinks[slug] = [];
	}

	for (const doc of verifiedEntries) {
		if (doc.slug === 'index' || doc.slug === 'play') continue;
		const relPath = `${doc.slug}.md`;
		const outgoingSlugs = extractInternalLinks(doc.body || '', relPath, validSlugs);
		const sourceUrl = slugToUrl(doc.slug);

		for (const targetSlug of outgoingSlugs) {
			if (targetSlug === doc.slug || targetSlug === 'play' || targetSlug === 'index') continue;
			const list = backlinks[targetSlug];
			if (list && !list.some((item) => item.slug === doc.slug)) {
				list.push({
					slug: doc.slug,
					url: sourceUrl,
					title: String(doc.title || doc.slug),
					category: doc.category || null,
					catalog_code: catalogMap[doc.slug] || 'ENT-00',
				});
			}
		}
	}

	for (const slug of Object.keys(backlinks)) {
		backlinks[slug].sort(
			(a, b) => a.catalog_code.localeCompare(b.catalog_code) || a.title.localeCompare(b.title)
		);
	}

	const poolEntries = verifiedEntries
		.filter(
			(doc) =>
				doc.slug !== 'index' &&
				doc.slug !== 'play' &&
				doc.roast_tier &&
				typeof doc.roast_points === 'number' &&
				Array.isArray(doc.prompts) &&
				doc.prompts.length > 0
		)
		.map((doc) => ({
			slug: doc.slug,
			url: slugToUrl(doc.slug),
			title: String(doc.title || doc.slug),
			category: String(doc.category || 'varietals'),
			aliases: Array.isArray(doc.aliases) ? doc.aliases.map(String) : [],
			roast_tier: String(doc.roast_tier),
			roast_points: Number(doc.roast_points),
			prompts: doc.prompts.map(String),
			specs:
				doc.specs && typeof doc.specs === 'object'
					? Object.fromEntries(
							Object.entries(doc.specs).map(([k, v]) => [String(k), String(v)])
						)
					: {},
			sponsored: Boolean(doc.sponsored),
			shop_url: doc.shop_url ? String(doc.shop_url) : undefined,
			summary: extractSummary(doc, doc.body || ''),
		}))
		.sort((a, b) => a.roast_points - b.roast_points || a.title.localeCompare(b.title));

	const cremalionPool = {
		prompts: WEEKLY_PROMPTS,
		entries: poolEntries,
	};

	const backlinksWritten = writeJsonIfChanged(
		path.join(dataRoot, 'backlinks.json'),
		backlinks
	);
	const catalogWritten = writeJsonIfChanged(
		path.join(dataRoot, 'catalog.json'),
		catalogMap
	);
	const poolWritten = writeJsonIfChanged(
		path.join(dataRoot, 'cremalion-pool.json'),
		cremalionPool
	);

	return {
		docCount: verifiedEntries.length,
		poolCount: poolEntries.length,
		backlinksWritten,
		catalogWritten,
		poolWritten,
	};
}

export function generateWikiArtifacts(projectRoot = process.cwd()) {
	const { dbExists, entries } = loadAllWikiEntries(projectRoot, { onlyVerified: true });
	if (!dbExists) {
		return {
			docCount: 0,
			poolCount: 0,
			backlinksWritten: false,
			poolWritten: false,
		};
	}

	const resolvedEntries = entries.map((entry) => {
		const { body } = readProseOrFallback(projectRoot, entry);
		return { ...entry, body };
	});

	return syncArtifactsFromEntries(projectRoot, resolvedEntries);
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const result = generateWikiArtifacts(process.cwd());
	console.log(
		`[cremalion] Indexed ${result.docCount} DB entries, ${result.poolCount} game entries.`
	);
}
