import fs from 'node:fs';
import path from 'node:path';
import {
	loadAllWikiEntries,
	readProseOrFallback,
	writeJsonIfChanged,
} from './wikiDb.mjs';

export const DIFFICULTY_PROMPTS = [
	// EASY (Cafe — 30s)
	{
		id: 'easy-country',
		difficulty: 'easy',
		question: 'Name a coffee-producing country',
		hint: 'ICO producing origins from mainstream volume giants to rare highland micro-producers.',
	},
	{
		id: 'easy-brewing',
		difficulty: 'easy',
		question: 'Name a coffee brewing method',
		hint: 'Drip, espresso, pour-over, immersion, stovetop, or traditional extraction.',
	},
	{
		id: 'easy-cafe-drink',
		difficulty: 'easy',
		question: 'Name a cafe espresso or milk drink',
		hint: 'Classic espresso bar menu items, milk ratios, and iced cafe drinks.',
	},
	{
		id: 'easy-tasting-note',
		difficulty: 'easy',
		question: 'Name a coffee tasting note',
		hint: 'SCA Sensory Lexicon fruits, florals, sugars, chocolates, spices, or mouthfeel.',
	},
	{
		id: 'easy-processing',
		difficulty: 'easy',
		question: 'Name a coffee processing method',
		hint: 'How cherry skin and mucilage are removed or fermented before milling.',
	},

	// MEDIUM (Barista — 25s)
	{
		id: 'medium-varietal',
		difficulty: 'medium',
		question: 'Name a specialty coffee varietal or species',
		hint: 'Beyond the supermarket bag: landraces, hybrids, or wild Coffea species.',
	},
	{
		id: 'medium-compound',
		difficulty: 'medium',
		question: 'Name a chemical compound found in coffee',
		hint: 'Alkaloids, organic acids, sugars, lipids, or volatile aroma molecules.',
	},
	{
		id: 'medium-region',
		difficulty: 'medium',
		question: 'Name a famous specialty coffee growing region',
		hint: 'Specific mountain districts, valleys, and appellations rather than whole countries.',
	},
	{
		id: 'medium-fermentation',
		difficulty: 'medium',
		question: 'Name an experimental or fermentation-driven coffee process',
		hint: 'Sealed tanks, carbonic maceration, thermal shock, lactic, or koji protocols.',
	},
	{
		id: 'medium-manual-brewer',
		difficulty: 'medium',
		question: 'Name a manual pour-over or immersion brewer',
		hint: 'Conical, flat-bottom, cloth-filter, valved, or vacuum benchtop hardware.',
	},

	// HARD (Q-Grader — 20s, derived from verified WCR & PubChem SQLite columns)
	{
		id: 'hard-dwarf-stature',
		difficulty: 'hard',
		question: 'Name a dwarf-stature Arabica cultivar',
		hint: 'Short-internode cultivars cataloged as Dwarf/Compact in World Coffee Research.',
	},
	{
		id: 'hard-rust-resistant',
		difficulty: 'hard',
		question: 'Name a cultivar with documented leaf rust resistance',
		hint: 'Selections rated Intermediate or Highly Resistant to Hemileia vastatrix in WCR.',
	},
	{
		id: 'hard-organic-acid',
		difficulty: 'hard',
		question: 'Name an organic acid found in brewed coffee',
		hint: 'Carboxylic or phenolic acids verified in PubChem (excluding inorganic phosphoric acid).',
	},
	{
		id: 'hard-volatile-aroma',
		difficulty: 'hard',
		question: 'Name a volatile aroma compound in roasted coffee',
		hint: 'Monoterpenes, thiols, furanones, diketones, or methoxyphenols in PubChem.',
	},
	{
		id: 'hard-high-elevation',
		difficulty: 'hard',
		question: 'Name a cultivar suited to high elevation above 1600 MASL',
		hint: 'Arabica cultivars rated for High (>1600m) equatorial altitude in WCR.',
	},
];

export const WEEKLY_PROMPTS = DIFFICULTY_PROMPTS;

function normalizeMatchKey(raw) {
	return String(raw || '')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/['’`"]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

function normalizeTierLabel(raw) {
	const key = String(raw || '').trim().toLowerCase();
	if (key === 'green' || key === 'green bean') return 'Green Bean';
	if (key === 'coal') return 'Coal';
	if (key === 'french' || key === 'french / vienna') return 'French';
	if (key === 'medium-dark' || key === 'full city') return 'Medium-Dark';
	if (key === 'city') return 'City';
	if (key === 'nordic') return 'Nordic';
	if (key === 'ultralight') return 'Ultralight';
	return 'Medium-Dark';
}

function deriveDynamicPromptsForVerifiedEntry(doc) {
	const promptSet = new Set(Array.isArray(doc.prompts) ? doc.prompts.map(String) : []);
	const specs = doc.specs && typeof doc.specs === 'object' ? doc.specs : {};
	const tags = new Set(Array.isArray(doc.tags) ? doc.tags.map((t) => String(t).toLowerCase()) : []);
	const cat = String(doc.category || '');
	const slug = String(doc.slug || '');

	if (cat === 'varietals') {
		promptSet.add('medium-varietal');
		if (/dwarf|compact/i.test(String(specs.Stature || ''))) {
			promptSet.add('hard-dwarf-stature');
		}
		if (/highly resistant|intermediate resistance/i.test(String(specs['Leaf Rust Resistance'] || ''))) {
			promptSet.add('hard-rust-resistant');
		}
		if (/>1600/i.test(String(specs['Optimal Altitude (MASL)'] || ''))) {
			promptSet.add('hard-high-elevation');
		}
	}

	if (cat === 'processing') {
		promptSet.add('easy-processing');
		if (tags.has('anaerobic') || /anaerobic|fermentation/i.test(slug)) {
			promptSet.add('medium-fermentation');
		}
	}

	if (cat === 'brewing') {
		promptSet.add('easy-brewing');
		if (slug === 'brewing/espresso') {
			promptSet.add('easy-cafe-drink');
		}
		if (slug === 'brewing/french-press' || slug === 'brewing/v60') {
			promptSet.add('medium-manual-brewer');
		}
	}

	if (cat === 'notes') {
		promptSet.add('easy-tasting-note');
	}

	if (cat === 'science') {
		const discipline = String(specs['Scientific Discipline'] || '');
		const isCompound = tags.has('pubchem-verified') || /pubchem cid/i.test(discipline);
		if (isCompound) {
			promptSet.add('medium-compound');
		}
		if (/acid/i.test(`${discipline} ${doc.title || ''}`) && !/inorganic/i.test(discipline)) {
			promptSet.add('hard-organic-acid');
		}
		if (/volatile|monoterpene|methoxyphenol|furan thiol|furanone|diketone/i.test(discipline)) {
			promptSet.add('hard-volatile-aroma');
		}
	}

	return Array.from(promptSet);
}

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
		.map((doc) => {
			const wikiUrl = slugToUrl(doc.slug);
			return {
				slug: doc.slug,
				url: wikiUrl,
				wikiUrl,
				hasWikiPage: true,
				title: String(doc.title || doc.slug),
				category: String(doc.category || 'varietals'),
				aliases: Array.isArray(doc.aliases) ? doc.aliases.map(String) : [],
				roast_tier: normalizeTierLabel(doc.roast_tier),
				roast_points: Number(doc.roast_points),
				prompts: deriveDynamicPromptsForVerifiedEntry(doc),
				specs:
					doc.specs && typeof doc.specs === 'object'
						? Object.fromEntries(
								Object.entries(doc.specs).map(([k, v]) => [String(k), String(v)])
							)
						: {},
				sponsored: Boolean(doc.sponsored),
				shop_url: doc.shop_url ? String(doc.shop_url) : undefined,
				summary: extractSummary(doc, doc.body || ''),
			};
		});

	// Build lookup maps to deduplicate reference answers whose title/aliases match a verified wiki page's title/slug.
	const verifiedByTitle = new Map();
	const verifiedByCategoryAndIdentity = new Map();
	for (const ve of poolEntries) {
		const tKey = normalizeMatchKey(ve.title);
		if (tKey && !verifiedByTitle.has(tKey)) {
			verifiedByTitle.set(tKey, ve);
		}
		const baseSlug = ve.slug.split('/').pop() || ve.slug;
		const identityKeys = [tKey, normalizeMatchKey(baseSlug)].filter(Boolean);
		for (const k of identityKeys) {
			const ck = `${ve.category}::${k}`;
			if (!verifiedByCategoryAndIdentity.has(ck)) {
				verifiedByCategoryAndIdentity.set(ck, ve);
			}
		}
	}

	const refPath = path.join(dataRoot, 'reference-answers.json');
	if (fs.existsSync(refPath)) {
		try {
			const refRaw = JSON.parse(fs.readFileSync(refPath, 'utf8'));
			const refList = Array.isArray(refRaw?.entries) ? refRaw.entries : [];
			const seenRefKeys = new Set();

			for (const ref of refList) {
				const refTitle = String(ref.title || '').trim();
				const refCat = String(ref.category || 'varietals').trim();
				const refSlug = String(ref.slug || `${refCat}/${normalizeMatchKey(refTitle).replace(/\s+/g, '-')}`);
				if (!refTitle || !refSlug) continue;

				const refKeys = [
					normalizeMatchKey(refTitle),
					normalizeMatchKey(refSlug.split('/').pop() || refSlug),
					...(Array.isArray(ref.aliases) ? ref.aliases.map(normalizeMatchKey) : []),
				].filter(Boolean);

				let matchedVerified = verifiedByTitle.get(normalizeMatchKey(refTitle)) || null;
				if (!matchedVerified) {
					for (const k of refKeys) {
						const hit = verifiedByCategoryAndIdentity.get(`${refCat}::${k}`);
						if (hit) {
							matchedVerified = hit;
							break;
						}
					}
				}

				if (matchedVerified) {
					// Merge prompt memberships onto the verified wiki entry without adding a duplicate.
					const mergedPrompts = new Set([
						...matchedVerified.prompts,
						...(Array.isArray(ref.prompts) ? ref.prompts.map(String) : []),
					]);
					matchedVerified.prompts = Array.from(mergedPrompts);
					continue;
				}

				const dedupKey = `${refCat}::${normalizeMatchKey(refTitle)}`;
				if (seenRefKeys.has(dedupKey)) continue;
				seenRefKeys.add(dedupKey);

				poolEntries.push({
					slug: refSlug,
					url: slugToUrl(refSlug),
					hasWikiPage: false,
					title: refTitle,
					category: refCat,
					aliases: Array.isArray(ref.aliases) ? ref.aliases.map(String) : [],
					roast_tier: normalizeTierLabel(ref.roast_tier),
					roast_points: Number(ref.roast_points || 30),
					prompts: Array.isArray(ref.prompts) ? ref.prompts.map(String) : [],
					specs:
						ref.specs && typeof ref.specs === 'object'
							? Object.fromEntries(
									Object.entries(ref.specs).map(([k, v]) => [String(k), String(v)])
								)
							: {},
					sponsored: false,
					summary: String(ref.summary || '').trim(),
				});
			}
		} catch (err) {
			console.warn('[cremalion] Failed to load reference-answers.json:', err);
		}
	}

	poolEntries.sort((a, b) => a.roast_points - b.roast_points || a.title.localeCompare(b.title));

	const cremalionPool = {
		prompts: DIFFICULTY_PROMPTS,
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
