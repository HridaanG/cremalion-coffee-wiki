import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const WIKI_CATEGORIES = [
	'varietals',
	'processing',
	'brewing',
	'science',
	'origins',
	'roasters',
	'notes',
];

export const DB_RELATIVE_PATH = path.join('src', 'data', 'wiki.db');
export const SNAPSHOT_RELATIVE_PATH = path.join('src', 'data', 'wiki-db.snapshot.json');
export const PROSE_RELATIVE_DIR = path.join('src', 'content', 'prose');

export function getDbPath(projectRoot = process.cwd()) {
	return path.join(projectRoot, DB_RELATIVE_PATH);
}

export function getSnapshotPath(projectRoot = process.cwd()) {
	return path.join(projectRoot, SNAPSHOT_RELATIVE_PATH);
}

export function getProseDir(projectRoot = process.cwd()) {
	return path.join(projectRoot, PROSE_RELATIVE_DIR);
}

export function writeJsonIfChanged(filePath, payload) {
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

export function ensureSchema(db) {
	db.exec('PRAGMA foreign_keys = ON;');
	db.exec(`
		CREATE TABLE IF NOT EXISTS entries (
			slug TEXT PRIMARY KEY,
			title TEXT NOT NULL,
			description TEXT DEFAULT '',
			subtitle TEXT,
			primary_metric TEXT,
			category TEXT NOT NULL CHECK (
				category IN ('varietals', 'processing', 'brewing', 'science', 'origins', 'roasters', 'notes')
			),
			roast_tier TEXT NOT NULL,
			roast_points INTEGER NOT NULL,
			sponsored INTEGER DEFAULT 0,
			shop_url TEXT,
			updated_at TEXT DEFAULT (datetime('now')),
			verified INTEGER NOT NULL DEFAULT 0,
			primary_source_title TEXT NOT NULL DEFAULT '',
			primary_source_url TEXT NOT NULL DEFAULT '',
			source_excerpt TEXT NOT NULL DEFAULT '',
			reviewed_by TEXT NOT NULL DEFAULT 'pending',
			is_keystone INTEGER NOT NULL DEFAULT 0
		);

		CREATE TABLE IF NOT EXISTS entry_tags (
			slug TEXT NOT NULL,
			tag TEXT NOT NULL,
			PRIMARY KEY (slug, tag),
			FOREIGN KEY (slug) REFERENCES entries(slug) ON DELETE CASCADE
		);

		CREATE TABLE IF NOT EXISTS aliases (
			slug TEXT NOT NULL,
			alias TEXT NOT NULL,
			PRIMARY KEY (slug, alias),
			FOREIGN KEY (slug) REFERENCES entries(slug) ON DELETE CASCADE
		);

		CREATE TABLE IF NOT EXISTS specs (
			slug TEXT NOT NULL,
			spec_key TEXT NOT NULL,
			spec_value TEXT NOT NULL,
			PRIMARY KEY (slug, spec_key),
			FOREIGN KEY (slug) REFERENCES entries(slug) ON DELETE CASCADE
		);

		CREATE TABLE IF NOT EXISTS game_prompts (
			slug TEXT NOT NULL,
			prompt TEXT NOT NULL,
			PRIMARY KEY (slug, prompt),
			FOREIGN KEY (slug) REFERENCES entries(slug) ON DELETE CASCADE
		);

		CREATE TABLE IF NOT EXISTS citations (
			slug TEXT NOT NULL,
			ref_num INTEGER NOT NULL,
			source_title TEXT NOT NULL,
			deep_url TEXT NOT NULL,
			locator TEXT DEFAULT '',
			verbatim_quote TEXT NOT NULL,
			PRIMARY KEY (slug, ref_num),
			FOREIGN KEY (slug) REFERENCES entries(slug) ON DELETE CASCADE
		);

		CREATE TABLE IF NOT EXISTS field_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			slug TEXT NOT NULL REFERENCES entries(slug) ON DELETE CASCADE,
			contributor_handle TEXT NOT NULL,
			contributor_role TEXT,
			brewer TEXT,
			burr_type TEXT,
			water_profile TEXT,
			observation TEXT NOT NULL,
			adjustment TEXT NOT NULL,
			verified_count INTEGER DEFAULT 1,
			created_at TEXT NOT NULL
		);

		CREATE INDEX IF NOT EXISTS idx_entries_category ON entries(category);
		CREATE INDEX IF NOT EXISTS idx_entries_roast_tier ON entries(roast_tier);
		CREATE INDEX IF NOT EXISTS idx_entry_tags_tag ON entry_tags(tag);
		CREATE INDEX IF NOT EXISTS idx_game_prompts_prompt ON game_prompts(prompt);
		CREATE INDEX IF NOT EXISTS idx_citations_slug ON citations(slug);
		CREATE INDEX IF NOT EXISTS idx_field_logs_slug ON field_logs(slug);
	`);

	const cols = new Set(db.prepare('PRAGMA table_info(entries)').all().map((c) => String(c.name)));
	const migrations = [
		['subtitle', 'TEXT'],
		['primary_metric', 'TEXT'],
		['verified', 'INTEGER NOT NULL DEFAULT 0'],
		['primary_source_title', "TEXT NOT NULL DEFAULT ''"],
		['primary_source_url', "TEXT NOT NULL DEFAULT ''"],
		['source_excerpt', "TEXT NOT NULL DEFAULT ''"],
		['reviewed_by', "TEXT NOT NULL DEFAULT 'pending'"],
		['is_keystone', 'INTEGER NOT NULL DEFAULT 0'],
	];
	for (const [col, def] of migrations) {
		if (!cols.has(col)) {
			db.exec(`ALTER TABLE entries ADD COLUMN ${col} ${def};`);
		}
	}
	db.exec('CREATE INDEX IF NOT EXISTS idx_entries_verified ON entries(verified);');
	db.exec('CREATE INDEX IF NOT EXISTS idx_entries_keystone ON entries(is_keystone);');
}

export function openWikiDb(projectRoot = process.cwd(), { initialize = false, readonly = false } = {}) {
	const dbPath = getDbPath(projectRoot);
	if (!initialize && !fs.existsSync(dbPath)) {
		return null;
	}
	const dir = path.dirname(dbPath);
	if (!fs.existsSync(dir)) {
		fs.mkdirSync(dir, { recursive: true });
	}
	const db = readonly
		? new DatabaseSync(dbPath, { readOnly: true })
		: new DatabaseSync(dbPath);
	db.exec('PRAGMA foreign_keys = ON;');
	if (!readonly) {
		ensureSchema(db);
	}
	return db;
}

export function stripYamlFrontmatter(raw) {
	const normalized = raw.replace(/\r\n/g, '\n');
	if (!normalized.startsWith('---\n')) {
		return normalized.replace(/^\n+/, '');
	}
	const endIdx = normalized.indexOf('\n---\n', 4);
	if (endIdx === -1) {
		return normalized.replace(/^\n+/, '');
	}
	return normalized.slice(endIdx + 5).replace(/^\n+/, '');
}

/**
 * Generates clean, spoiler-free fallback Markdown when a DB record has no prose file yet.
 */
export function buildSpecFallbackMarkdown(entry) {
	const lines = [];
	const intro = entry.description && entry.description.trim()
		? entry.description.trim()
		: `${entry.title} is an indexed technical entry in the Specialty Coffee Compendium.`;

	lines.push(intro, '');
	lines.push('## Technical Specification Sheet', '');

	const specEntries = Object.entries(entry.specs || {});
	if (specEntries.length > 0) {
		for (const [key, value] of specEntries) {
			lines.push(`- **${key}:** ${value}`);
		}
		lines.push('');
	} else {
		lines.push(
			`This compendium record is currently backed by structured database metadata under the **${entry.category}** catalog.`
		);
		lines.push('');
	}

	if (Array.isArray(entry.aliases) && entry.aliases.length > 0) {
		lines.push(`- **Known Aliases:** ${entry.aliases.join(', ')}`);
	}
	if (Array.isArray(entry.tags) && entry.tags.length > 0) {
		lines.push(`- **Catalog Tags:** ${entry.tags.map((t) => `#${t}`).join(' ')}`);
	}
	if ((entry.aliases?.length || 0) > 0 || (entry.tags?.length || 0) > 0) {
		lines.push('');
	}

	lines.push(
		`> *Extended field notes for **${entry.title}** have not been authored yet in \`src/content/prose/${entry.slug}.md\`. Use **Suggest an Edit** below to contribute mechanism, sensory notes, and dial-in protocols.*`
	);

	return lines.join('\n') + '\n';
}

export function readProseOrFallback(projectRoot, entry) {
	const prosePath = path.join(getProseDir(projectRoot), `${entry.slug}.md`);
	if (fs.existsSync(prosePath)) {
		const raw = fs.readFileSync(prosePath, 'utf8');
		const cleaned = stripYamlFrontmatter(raw).trimEnd();
		if (cleaned.length > 0) {
			return {
				body: `${cleaned}\n`,
				hasProseFile: true,
				prosePath,
			};
		}
	}
	return {
		body: buildSpecFallbackMarkdown(entry),
		hasProseFile: false,
		prosePath,
	};
}

/**
 * Bulk-loads all entries and relational child records using 5 O(N) queries (zero N+1 queries).
 */
export function loadAllWikiEntriesFromDb(
	db,
	{ sortForSnapshot = false, onlyVerified = false } = {}
) {
	const entryOrder = sortForSnapshot ? 'slug ASC' : 'category ASC, slug ASC';
	const whereClause = onlyVerified ? 'WHERE verified = 1' : '';
	const entryCols = new Set(
		db.prepare('PRAGMA table_info(entries)').all().map((c) => String(c.name))
	);
	const subtitleCol = entryCols.has('subtitle') ? 'subtitle' : 'NULL AS subtitle';
	const primaryMetricCol = entryCols.has('primary_metric')
		? 'primary_metric'
		: 'NULL AS primary_metric';
	const entriesRows = db
		.prepare(
			`SELECT slug, title, description, ${subtitleCol}, ${primaryMetricCol}, category, roast_tier, roast_points, sponsored, shop_url, updated_at,
			        verified, primary_source_title, primary_source_url, source_excerpt, reviewed_by, is_keystone
			 FROM entries
			 ${whereClause}
			 ORDER BY ${entryOrder}`
		)
		.all();

	const tagsMap = new Map();
	for (const row of db.prepare('SELECT slug, tag FROM entry_tags ORDER BY slug ASC, tag ASC').all()) {
		let list = tagsMap.get(row.slug);
		if (!list) {
			list = [];
			tagsMap.set(row.slug, list);
		}
		list.push(row.tag);
	}

	const aliasOrder = sortForSnapshot ? 'slug ASC, alias ASC' : 'slug ASC, rowid ASC';
	const aliasesMap = new Map();
	for (const row of db.prepare(`SELECT slug, alias FROM aliases ORDER BY ${aliasOrder}`).all()) {
		let list = aliasesMap.get(row.slug);
		if (!list) {
			list = [];
			aliasesMap.set(row.slug, list);
		}
		list.push(row.alias);
	}

	const specOrder = sortForSnapshot ? 'slug ASC, spec_key ASC' : 'slug ASC, rowid ASC';
	const specsMap = new Map();
	for (const row of db
		.prepare(`SELECT slug, spec_key, spec_value FROM specs ORDER BY ${specOrder}`)
		.all()) {
		let obj = specsMap.get(row.slug);
		if (!obj) {
			obj = {};
			specsMap.set(row.slug, obj);
		}
		obj[row.spec_key] = row.spec_value;
	}

	const promptOrder = sortForSnapshot ? 'slug ASC, prompt ASC' : 'slug ASC, rowid ASC';
	const promptsMap = new Map();
	for (const row of db.prepare(`SELECT slug, prompt FROM game_prompts ORDER BY ${promptOrder}`).all()) {
		let list = promptsMap.get(row.slug);
		if (!list) {
			list = [];
			promptsMap.set(row.slug, list);
		}
		list.push(row.prompt);
	}

	const citationsMap = new Map();
	const hasCitationsTable = db
		.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'citations'")
		.get();
	if (hasCitationsTable) {
		for (const row of db
			.prepare(
				'SELECT slug, ref_num, source_title, deep_url, locator, verbatim_quote FROM citations ORDER BY slug ASC, ref_num ASC'
			)
			.all()) {
			let list = citationsMap.get(row.slug);
			if (!list) {
				list = [];
				citationsMap.set(row.slug, list);
			}
			list.push({
				ref_num: Number(row.ref_num),
				source_title: String(row.source_title),
				deep_url: String(row.deep_url),
				locator: row.locator ? String(row.locator) : '',
				verbatim_quote: String(row.verbatim_quote),
			});
		}
	}

	return entriesRows.map((row) => ({
		slug: String(row.slug),
		title: String(row.title),
		description: row.description ? String(row.description) : '',
		subtitle: row.subtitle ? String(row.subtitle) : undefined,
		primary_metric: row.primary_metric ? String(row.primary_metric) : undefined,
		category: String(row.category),
		roast_tier: String(row.roast_tier),
		roast_points: Number(row.roast_points),
		sponsored: Boolean(row.sponsored),
		shop_url: row.shop_url ? String(row.shop_url) : undefined,
		updated_at: row.updated_at ? String(row.updated_at) : null,
		verified: Number(row.verified || 0),
		primary_source_title: row.primary_source_title ? String(row.primary_source_title) : '',
		primary_source_url: row.primary_source_url ? String(row.primary_source_url) : '',
		source_excerpt: row.source_excerpt ? String(row.source_excerpt) : '',
		reviewed_by: row.reviewed_by ? String(row.reviewed_by) : 'pending',
		is_keystone: Number(row.is_keystone || 0),
		tags: tagsMap.get(row.slug) || [],
		aliases: aliasesMap.get(row.slug) || [],
		specs: specsMap.get(row.slug) || {},
		prompts: promptsMap.get(row.slug) || [],
		citations: citationsMap.get(row.slug) || [],
	}));
}

export function loadAllWikiEntries(projectRoot = process.cwd(), options = {}) {
	const db = openWikiDb(projectRoot, { initialize: false, readonly: true });
	if (!db) {
		return { dbExists: false, entries: [] };
	}
	try {
		const entries = loadAllWikiEntriesFromDb(db, options);
		return { dbExists: true, entries };
	} finally {
		db.close();
	}
}

export function loadAllFieldLogsFromDb(db) {
	const hasTable = db
		.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'field_logs'")
		.get();
	if (!hasTable) {
		return [];
	}
	return db
		.prepare(
			`SELECT id, slug, contributor_handle, contributor_role, brewer, burr_type, water_profile,
			        observation, adjustment, verified_count, created_at
			 FROM field_logs
			 ORDER BY slug ASC, id ASC`
		)
		.all()
		.map((row) => ({
			id: Number(row.id),
			slug: String(row.slug),
			contributor_handle: String(row.contributor_handle),
			contributor_role: row.contributor_role ? String(row.contributor_role) : null,
			brewer: row.brewer ? String(row.brewer) : null,
			burr_type: row.burr_type ? String(row.burr_type) : null,
			water_profile: row.water_profile ? String(row.water_profile) : null,
			observation: String(row.observation),
			adjustment: String(row.adjustment),
			verified_count: Number(row.verified_count ?? 1),
			created_at: String(row.created_at),
		}));
}

export function getFieldLogsForSlug(slug, projectRoot = process.cwd()) {
	if (!slug) return [];
	const db = openWikiDb(projectRoot, { initialize: false, readonly: true });
	if (!db) return [];
	try {
		const hasTable = db
			.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'field_logs'")
			.get();
		if (!hasTable) return [];
		return db
			.prepare(
				`SELECT id, slug, contributor_handle, contributor_role, brewer, burr_type, water_profile,
				        observation, adjustment, verified_count, created_at
				 FROM field_logs
				 WHERE slug = ?
				 ORDER BY verified_count DESC, created_at DESC, id DESC`
			)
			.all(slug)
			.map((row) => ({
				id: Number(row.id),
				slug: String(row.slug),
				contributor_handle: String(row.contributor_handle),
				contributor_role: row.contributor_role ? String(row.contributor_role) : null,
				brewer: row.brewer ? String(row.brewer) : null,
				burr_type: row.burr_type ? String(row.burr_type) : null,
				water_profile: row.water_profile ? String(row.water_profile) : null,
				observation: String(row.observation),
				adjustment: String(row.adjustment),
				verified_count: Number(row.verified_count ?? 1),
				created_at: String(row.created_at),
			}));
	} finally {
		db.close();
	}
}

export function exportDbSnapshot(db, projectRoot = process.cwd()) {
	const entries = loadAllWikiEntriesFromDb(db, { sortForSnapshot: true }).map((entry) => ({
		slug: entry.slug,
		title: entry.title,
		description: entry.description,
		subtitle: entry.subtitle ?? null,
		primary_metric: entry.primary_metric ?? null,
		category: entry.category,
		roast_tier: entry.roast_tier,
		roast_points: entry.roast_points,
		sponsored: entry.sponsored,
		shop_url: entry.shop_url ?? null,
		updated_at: entry.updated_at,
		verified: entry.verified,
		primary_source_title: entry.primary_source_title,
		primary_source_url: entry.primary_source_url,
		source_excerpt: entry.source_excerpt,
		reviewed_by: entry.reviewed_by,
		is_keystone: entry.is_keystone,
		tags: entry.tags,
		aliases: entry.aliases,
		specs: entry.specs,
		prompts: entry.prompts,
		citations: entry.citations,
	}));

	const fieldLogs = loadAllFieldLogsFromDb(db);

	const snapshot = {
		version: 1,
		entryCount: entries.length,
		fieldLogCount: fieldLogs.length,
		entries,
		field_logs: fieldLogs,
	};

	const snapshotPath = getSnapshotPath(projectRoot);
	const changed = writeJsonIfChanged(snapshotPath, snapshot);
	return { snapshotPath, changed, entryCount: entries.length };
}

/**
 * Atomically upserts one wiki entry and replaces its relational tags, aliases, specs, prompts, and citations.
 */
export function upsertWikiEntry(db, payload) {
	const {
		slug,
		title,
		description = '',
		subtitle = null,
		primary_metric = null,
		category,
		roast_tier = 'City',
		roast_points = 60,
		sponsored = false,
		shop_url = null,
		updated_at = new Date().toISOString(),
		verified = 0,
		primary_source_title = '',
		primary_source_url = '',
		source_excerpt = '',
		reviewed_by = 'pending',
		is_keystone = 0,
		tags = [],
		aliases = [],
		specs = {},
		prompts = [],
		citations = [],
	} = payload;

	if (!slug || !title || !category) {
		throw new Error(`upsertWikiEntry requires slug, title, and category (got slug=${slug})`);
	}

	db.exec('BEGIN IMMEDIATE;');
	try {
		db.prepare(`
			INSERT INTO entries (
				slug, title, description, subtitle, primary_metric, category,
				roast_tier, roast_points, sponsored, shop_url, updated_at,
				verified, primary_source_title, primary_source_url, source_excerpt,
				reviewed_by, is_keystone
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(slug) DO UPDATE SET
				title = excluded.title,
				description = excluded.description,
				subtitle = excluded.subtitle,
				primary_metric = excluded.primary_metric,
				category = excluded.category,
				roast_tier = excluded.roast_tier,
				roast_points = excluded.roast_points,
				sponsored = excluded.sponsored,
				shop_url = excluded.shop_url,
				updated_at = excluded.updated_at,
				verified = excluded.verified,
				primary_source_title = excluded.primary_source_title,
				primary_source_url = excluded.primary_source_url,
				source_excerpt = excluded.source_excerpt,
				reviewed_by = excluded.reviewed_by,
				is_keystone = excluded.is_keystone
		`).run(
			slug,
			title,
			description,
			subtitle,
			primary_metric,
			category,
			roast_tier,
			Number(roast_points),
			sponsored ? 1 : 0,
			shop_url,
			updated_at,
			verified ? 1 : 0,
			primary_source_title,
			primary_source_url,
			source_excerpt,
			reviewed_by,
			is_keystone ? 1 : 0
		);

		db.prepare('DELETE FROM entry_tags WHERE slug = ?').run(slug);
		const insertTag = db.prepare('INSERT OR IGNORE INTO entry_tags (slug, tag) VALUES (?, ?)');
		for (const tag of new Set(tags.map((t) => String(t).trim()).filter(Boolean))) {
			insertTag.run(slug, tag);
		}

		db.prepare('DELETE FROM aliases WHERE slug = ?').run(slug);
		const insertAlias = db.prepare('INSERT OR IGNORE INTO aliases (slug, alias) VALUES (?, ?)');
		for (const alias of new Set(aliases.map((a) => String(a).trim()).filter(Boolean))) {
			insertAlias.run(slug, alias);
		}

		db.prepare('DELETE FROM specs WHERE slug = ?').run(slug);
		const insertSpec = db.prepare('INSERT OR IGNORE INTO specs (slug, spec_key, spec_value) VALUES (?, ?, ?)');
		for (const [k, v] of Object.entries(specs || {})) {
			const val = String(v ?? '').trim();
			if (k && val) {
				insertSpec.run(slug, String(k), val);
			}
		}

		db.prepare('DELETE FROM game_prompts WHERE slug = ?').run(slug);
		const insertPrompt = db.prepare('INSERT OR IGNORE INTO game_prompts (slug, prompt) VALUES (?, ?)');
		for (const p of new Set(prompts.map((x) => String(x).trim()).filter(Boolean))) {
			insertPrompt.run(slug, p);
		}

		db.prepare('DELETE FROM citations WHERE slug = ?').run(slug);
		const insertCitation = db.prepare(`
			INSERT INTO citations (slug, ref_num, source_title, deep_url, locator, verbatim_quote)
			VALUES (?, ?, ?, ?, ?, ?)
		`);
		for (const c of citations) {
			insertCitation.run(
				slug,
				Number(c.ref_num),
				String(c.source_title),
				String(c.deep_url),
				String(c.locator || ''),
				String(c.verbatim_quote)
			);
		}

		db.exec('COMMIT;');
	} catch (error) {
		try {
			db.exec('ROLLBACK;');
		} catch {
			// Ignore rollback error if transaction was not active or already rolled back.
		}
		throw error;
	}
}
