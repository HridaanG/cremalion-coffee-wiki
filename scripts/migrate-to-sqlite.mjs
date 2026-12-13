import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import {
	exportDbSnapshot,
	getProseDir,
	openWikiDb,
} from '../src/lib/wikiDb.mjs';
import { generateWikiArtifacts } from '../src/lib/wikiGenerator.mjs';

function walkFiles(dir, rootDir) {
	if (!fs.existsSync(dir)) return [];
	const results = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...walkFiles(fullPath, rootDir));
		} else if (/\.(md|mdx)$/i.test(entry.name)) {
			results.push(path.relative(rootDir, fullPath).replace(/\\/g, '/'));
		}
	}
	return results.sort();
}

function removeEmptySubdirs(dir, rootDir) {
	if (!fs.existsSync(dir)) return;
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const fullPath = path.join(dir, entry.name);
		removeEmptySubdirs(fullPath, rootDir);
		if (fs.readdirSync(fullPath).length === 0 && fullPath !== rootDir) {
			fs.rmdirSync(fullPath);
		}
	}
}

function filePathToSlug(relPath) {
	let slug = relPath.replace(/\.(md|mdx)$/i, '');
	if (slug === 'index') return 'index';
	if (slug.endsWith('/index')) slug = slug.slice(0, -'/index'.length);
	return slug;
}

function parseFrontmatterAndBody(raw) {
	const normalized = raw.replace(/\r\n/g, '\n');
	if (!normalized.startsWith('---\n')) {
		return { data: {}, body: normalized.trimStart() };
	}
	const endIdx = normalized.indexOf('\n---\n', 4);
	if (endIdx === -1) {
		return { data: {}, body: normalized.trimStart() };
	}
	const yamlBlock = normalized.slice(4, endIdx);
	const body = normalized.slice(endIdx + 5).replace(/^\n+/, '');
	const data = parseYaml(yamlBlock) || {};
	return { data, body };
}

/**
 * Derives clean, spoiler-free technical domain tags from article specs and prose.
 * Never includes Cremalion roast_tier or roast_points metadata.
 */
function deriveDomainTags(slug, data, body) {
	const tags = new Set(Array.isArray(data.tags) ? data.tags.map(String) : []);
	const category = String(data.category || slug.split('/')[0] || 'varietals');
	const haystack = `${slug} ${data.title || ''} ${data.description || ''} ${JSON.stringify(data.specs || {})} ${body}`.toLowerCase();

	if (category === 'varietals') {
		if (/\bdiploid\b|\bstenophylla\b|\beugenioides\b|\brobusta\b|\bcanephora\b/.test(haystack)) {
			tags.add(/\bcaffea\s+(eugenioides|stenophylla|canephora)\b|wild/i.test(haystack) ? 'wild-species' : 'non-arabica');
		} else {
			tags.add('arabica-cultivar');
		}
		if (/\bbourbon\b/.test(haystack)) tags.add('bourbon-lineage');
		if (/\btypica\b/.test(haystack)) tags.add('typica-lineage');
		if (/\bhybrid\b|\bcross\b|\bcastillo\b|\bcatimor\b|\bsln\s*795\b|\bpacamara\b|\bsidra\b/.test(haystack)) tags.add('hybrid-cultivar');
		if (/\blandrace\b|\bheirloom\b|\bethiopia|\bsudan rume\b/.test(haystack)) tags.add('heirloom-landrace');
		if (/\blow[- ]caffeine\b|\blaurina\b|\bbourbon pointu\b|\b0\.6%/.test(haystack)) tags.add('low-caffeine');
		if (/\brust[- ]resistan/i.test(haystack)) tags.add('rust-resistant');
	}

	if (category === 'processing') {
		if (/\bferment|\bkoji\b|\blactic\b|\byeast\b|\bmosto\b|\bmaceration\b/.test(haystack)) tags.add('fermentation');
		if (/\banaerobic\b|\bcarbonic\b|\bsealed tank\b|\boxygen[- ]free\b/.test(haystack)) tags.add('anaerobic');
		if (/\bwashed\b|\bmucilage remov|\bfermentation tank\b/.test(haystack)) tags.add('washed-process');
		if (/\bnatural\b|\bwhole[- ]cherry\b|\braised bed\b/.test(haystack)) tags.add('dry-process');
		if (/\bhoney\b|\bpulped natural\b|\bwet[- ]hulled\b|\bgiling basah\b/.test(haystack)) tags.add('mucilage-retained');
		if (/\bthermal\b|\bcryo\b|\bice\b|\bfreezing\b|\bhot[- ]water\b/.test(haystack)) tags.add('thermal-protocol');
		if (/\binoculat|\bkoji\b|\bsaccharomyces\b|\blactobacillus\b/.test(haystack)) tags.add('microbial-inoculation');
	}

	if (category === 'brewing') {
		if (/\bespresso\b|\bportafilter\b|\bbar\b|\bpuck\b/.test(haystack)) tags.add('espresso');
		if (/\bpercolation\b|\bdripper\b|\bpour[- ]over\b/.test(haystack)) tags.add('percolation');
		if (/\bimmersion\b|\bsteep\b|\bfrench press\b|\bsiphon\b|\bclever\b|\bhario switch\b/.test(haystack)) tags.add('immersion');
		if (/\bconical\b|\bv60\b|\b60°\b|\bkono\b/.test(haystack)) tags.add('conical-geometry');
		if (/\bflat[- ]bottom\b|\bkalita\b|\bapril\b/.test(haystack)) tags.add('flat-bottom-geometry');
		if (/\bzero[- ]bypass\b|\bno[- ]bypass\b|\btricolate\b/.test(haystack)) tags.add('zero-bypass');
		if (/\bturbo\b|\bsoup shot\b|\blow[- ]pressure\b|\b6\.0 bar\b|\b1–2 bar\b/.test(haystack)) tags.add('low-pressure');
		if (/\bflannel\b|\bcloth filter\b/.test(haystack)) tags.add('cloth-filter');
		if (/\bpaper filter\b|\babaca\b|\bbonded paper\b/.test(haystack)) tags.add('paper-filter');
	}

	if (category === 'science') {
		if (/\bwater\b|\balkalinity\b|\bhardness\b|\bkh\b|\bgh\b|\bbuffer\b/.test(haystack)) tags.add('water-chemistry');
		if (/\bextraction yield\b|\btds\b|\brefractometer\b|\bbypass\b|\bchanneling\b|\bfines\b/.test(haystack)) tags.add('extraction-physics');
		if (/\bmaillard\b|\bfirst crack\b|\bagtron\b|\broast\b/.test(haystack)) tags.add('roast-chemistry');
		if (/\brpm\b|\bburr\b|\bparticle size distribution\b/.test(haystack)) tags.add('grinder-physics');
		if (/\brefractometer\b|\brefractive index\b/.test(haystack)) tags.add('refractometry');
		if (/\baw\b|\bwater activity\b|\bspectrophotometr/.test(haystack)) tags.add('qc-metrology');
	}

	if (category === 'origins') {
		if (/\bethiopia\b|\bkenya\b/.test(haystack)) tags.add('east-africa');
		if (/\bpanama\b|\bcolombia\b/.test(haystack)) tags.add('latin-america');
		if (/\bindia\b|\bkarnataka\b/.test(haystack)) tags.add('south-asia');
		if (/\bethiopia\b/.test(haystack)) tags.add('ethiopia');
		if (/\bkenya\b/.test(haystack)) tags.add('kenya');
		if (/\bpanama\b/.test(haystack)) tags.add('panama');
		if (/\bindia\b/.test(haystack)) tags.add('india');
		if (/\bvolcanic\b/.test(haystack)) tags.add('volcanic-soil');
	}

	if (category === 'roasters') {
		if (/\bloring\b|\bconvection\b/.test(haystack)) tags.add('convection-roasting');
		if (/\boslo\b|\bwendelboe\b/.test(haystack)) tags.add('scandinavian-style');
		if (/\bbrooklyn\b|\bsey\b|\bagtron\b/.test(haystack)) tags.add('high-clarity-filter');
		if (data.sponsored) tags.add('featured-spotlight');
	}

	// Cross-cutting region tags if strongly tied to origin articles
	if (category !== 'origins') {
		if (/\bkenya|\bsl28|\bsl34|\bnyeri\b/.test(haystack)) tags.add('kenya');
		if (/\bethiopia|\byirgacheffe|\bwush wush|\bgeisha\b/.test(haystack)) tags.add('ethiopia');
	}

	return Array.from(tags).sort();
}

function migrate(projectRoot = process.cwd()) {
	const docsRoot = path.join(projectRoot, 'src', 'content', 'docs');
	const proseRoot = getProseDir(projectRoot);
	const relFiles = walkFiles(docsRoot, docsRoot);

	const articleFiles = relFiles.filter((relPath) => {
		const slug = filePathToSlug(relPath);
		return slug !== 'index' && slug !== 'play' && slug !== '404';
	});

	if (articleFiles.length === 0) {
		console.log('[migrate] No article files remaining in src/content/docs/ to migrate.');
		return;
	}

	const db = openWikiDb(projectRoot, { initialize: true });
	const nowIso = new Date().toISOString();

	const upsertEntry = db.prepare(`
		INSERT INTO entries (slug, title, description, category, roast_tier, roast_points, sponsored, shop_url, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(slug) DO UPDATE SET
			title = excluded.title,
			description = excluded.description,
			category = excluded.category,
			roast_tier = excluded.roast_tier,
			roast_points = excluded.roast_points,
			sponsored = excluded.sponsored,
			shop_url = excluded.shop_url,
			updated_at = excluded.updated_at
	`);

	const deleteTags = db.prepare('DELETE FROM entry_tags WHERE slug = ?');
	const insertTag = db.prepare('INSERT OR IGNORE INTO entry_tags (slug, tag) VALUES (?, ?)');

	const deleteAliases = db.prepare('DELETE FROM aliases WHERE slug = ?');
	const insertAlias = db.prepare('INSERT OR IGNORE INTO aliases (slug, alias) VALUES (?, ?)');

	const deleteSpecs = db.prepare('DELETE FROM specs WHERE slug = ?');
	const insertSpec = db.prepare('INSERT OR IGNORE INTO specs (slug, spec_key, spec_value) VALUES (?, ?, ?)');

	const deletePrompts = db.prepare('DELETE FROM game_prompts WHERE slug = ?');
	const insertPrompt = db.prepare('INSERT OR IGNORE INTO game_prompts (slug, prompt) VALUES (?, ?)');

	const migratedFiles = [];

	db.exec('BEGIN IMMEDIATE;');
	try {
		for (const relPath of articleFiles) {
			const absDocPath = path.join(docsRoot, relPath);
			const raw = fs.readFileSync(absDocPath, 'utf8');
			const { data, body } = parseFrontmatterAndBody(raw);
			const slug = filePathToSlug(relPath);
			const category = String(data.category || slug.split('/')[0] || 'varietals');
			const title = String(data.title || slug);
			const description = typeof data.description === 'string' ? data.description.trim() : '';
			const roastTier = String(data.roast_tier || 'Medium-Dark');
			const roastPoints = typeof data.roast_points === 'number' ? data.roast_points : 30;
			const sponsored = data.sponsored ? 1 : 0;
			const shopUrl = data.shop_url ? String(data.shop_url) : null;

			upsertEntry.run(
				slug,
				title,
				description,
				category,
				roastTier,
				roastPoints,
				sponsored,
				shopUrl,
				nowIso
			);

			const tags = deriveDomainTags(slug, data, body);
			deleteTags.run(slug);
			for (const tag of tags) {
				insertTag.run(slug, tag);
			}

			const aliases = Array.isArray(data.aliases) ? data.aliases.map(String) : [];
			deleteAliases.run(slug);
			for (const alias of aliases) {
				insertAlias.run(slug, alias);
			}

			const specs = data.specs && typeof data.specs === 'object' ? Object.entries(data.specs) : [];
			deleteSpecs.run(slug);
			for (const [k, v] of specs) {
				insertSpec.run(slug, String(k), String(v));
			}

			const prompts = Array.isArray(data.prompts) ? data.prompts.map(String) : [];
			deletePrompts.run(slug);
			for (const prompt of prompts) {
				insertPrompt.run(slug, prompt);
			}

			const prosePath = path.join(proseRoot, `${slug}.md`);
			fs.mkdirSync(path.dirname(prosePath), { recursive: true });
			fs.writeFileSync(prosePath, `${body.trimEnd()}\n`, 'utf8');

			migratedFiles.push({ absDocPath, slug, tagsCount: tags.length });
		}
		db.exec('COMMIT;');
	} catch (error) {
		db.exec('ROLLBACK;');
		db.close();
		throw error;
	}

	// Only remove legacy docs files after SQLite commit and prose write succeed cleanly.
	for (const item of migratedFiles) {
		fs.unlinkSync(item.absDocPath);
	}
	removeEmptySubdirs(docsRoot, docsRoot);

	const snapshotRes = exportDbSnapshot(db, projectRoot);
	db.close();

	const artifactsRes = generateWikiArtifacts(projectRoot);

	console.log(`[migrate] Migrated ${migratedFiles.length} entries into src/data/wiki.db & src/content/prose/`);
	console.log(`[migrate] Snapshot: ${snapshotRes.snapshotPath} (${snapshotRes.entryCount} entries)`);
	console.log(`[migrate] Artifacts synced: ${artifactsRes.docCount} docs, ${artifactsRes.poolCount} Cremalion entries.`);
}

migrate(process.cwd());
