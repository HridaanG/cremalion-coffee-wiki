import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

const WEEKLY_PROMPTS = [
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

function walkDocs(dir, rootDir) {
	if (!fs.existsSync(dir)) return [];
	const results = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...walkDocs(fullPath, rootDir));
		} else if (/\.(md|mdx)$/i.test(entry.name)) {
			results.push(path.relative(rootDir, fullPath).replace(/\\/g, '/'));
		}
	}
	return results;
}

function filePathToSlug(relPath) {
	let slug = relPath.replace(/\.(md|mdx)$/i, '');
	if (slug === 'index') return 'index';
	if (slug.endsWith('/index')) slug = slug.slice(0, -'/index'.length);
	return slug;
}

function slugToUrl(slug) {
	if (slug === 'index') return '/';
	return `/${slug}/`;
}

function parseFrontmatterAndBody(raw) {
	const normalized = raw.replace(/\r\n/g, '\n');
	if (!normalized.startsWith('---\n')) {
		return { data: {}, body: normalized };
	}
	const endIdx = normalized.indexOf('\n---\n', 4);
	if (endIdx === -1) {
		return { data: {}, body: normalized };
	}
	const yamlBlock = normalized.slice(4, endIdx);
	const body = normalized.slice(endIdx + 5);
	const data = parseYaml(yamlBlock) || {};
	return { data, body };
}

function stripCodeBlocks(markdown) {
	return markdown
		.replace(/```[\s\S]*?```/g, '')
		.replace(/~~~[\s\S]*?~~~/g, '')
		.replace(/`[^`\n]+`/g, '');
}

function extractSummary(data, body) {
	if (typeof data.description === 'string' && data.description.trim()) {
		return data.description.trim();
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

function writeJsonIfChanged(filePath, payload) {
	const dir = path.dirname(filePath);
	if (!fs.existsSync(dir)) {
		fs.mkdirSync(dir, { recursive: true });
	}
	const nextContent = JSON.stringify(payload, null, 2) + '\n';
	if (fs.existsSync(filePath)) {
		const prevContent = fs.readFileSync(filePath, 'utf8');
		if (prevContent === nextContent) {
			return false;
		}
	}
	fs.writeFileSync(filePath, nextContent, 'utf8');
	return true;
}

export function generateWikiArtifacts(projectRoot = process.cwd()) {
	const docsRoot = path.join(projectRoot, 'src', 'content', 'docs');
	const dataRoot = path.join(projectRoot, 'src', 'data');

	const relFiles = walkDocs(docsRoot, docsRoot);
	const parsedDocs = [];
	const validSlugs = new Set();

	for (const relPath of relFiles) {
		const absPath = path.join(docsRoot, relPath);
		const raw = fs.readFileSync(absPath, 'utf8');
		const { data, body } = parseFrontmatterAndBody(raw);
		const slug = filePathToSlug(relPath);
		validSlugs.add(slug);
		parsedDocs.push({
			relPath,
			slug,
			url: slugToUrl(slug),
			data,
			body,
		});
	}

	/** @type {Record<string, Array<{ slug: string; url: string; title: string; category: string | null; roast_tier: string | null; roast_points: number | null }>>} */
	const backlinks = {};
	for (const slug of validSlugs) {
		backlinks[slug] = [];
	}

	for (const doc of parsedDocs) {
		if (doc.slug === 'index' || doc.slug === 'play') continue;
		const outgoingSlugs = extractInternalLinks(doc.body, doc.relPath, validSlugs);
		for (const targetSlug of outgoingSlugs) {
			if (targetSlug === doc.slug || targetSlug === 'play' || targetSlug === 'index') continue;
			const list = backlinks[targetSlug];
			if (!list.some((item) => item.slug === doc.slug)) {
				list.push({
					slug: doc.slug,
					url: doc.url,
					title: String(doc.data.title || doc.slug),
					category: doc.data.category || null,
					roast_tier: doc.data.roast_tier || null,
					roast_points: typeof doc.data.roast_points === 'number' ? doc.data.roast_points : null,
				});
			}
		}
	}

	for (const slug of Object.keys(backlinks)) {
		backlinks[slug].sort((a, b) => {
			const ptsDiff = (b.roast_points ?? 0) - (a.roast_points ?? 0);
			if (ptsDiff !== 0) return ptsDiff;
			return a.title.localeCompare(b.title);
		});
	}

	const poolEntries = parsedDocs
		.filter(
			(doc) =>
				doc.slug !== 'index' &&
				doc.slug !== 'play' &&
				doc.data.roast_tier &&
				typeof doc.data.roast_points === 'number' &&
				Array.isArray(doc.data.prompts) &&
				doc.data.prompts.length > 0
		)
		.map((doc) => ({
			slug: doc.slug,
			url: doc.url,
			title: String(doc.data.title || doc.slug),
			category: String(doc.data.category || 'varietals'),
			aliases: Array.isArray(doc.data.aliases) ? doc.data.aliases.map(String) : [],
			roast_tier: String(doc.data.roast_tier),
			roast_points: Number(doc.data.roast_points),
			prompts: doc.data.prompts.map(String),
			specs:
				doc.data.specs && typeof doc.data.specs === 'object'
					? Object.fromEntries(
							Object.entries(doc.data.specs).map(([k, v]) => [String(k), String(v)])
						)
					: {},
			sponsored: Boolean(doc.data.sponsored),
			shop_url: doc.data.shop_url ? String(doc.data.shop_url) : undefined,
			summary: extractSummary(doc.data, doc.body),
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
	const poolWritten = writeJsonIfChanged(
		path.join(dataRoot, 'cremalion-pool.json'),
		cremalionPool
	);

	return {
		docCount: parsedDocs.length,
		poolCount: poolEntries.length,
		backlinksWritten,
		poolWritten,
	};
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const result = generateWikiArtifacts(process.cwd());
	console.log(
		`[cremalion] Indexed ${result.docCount} docs, ${result.poolCount} game entries.`
	);
}
