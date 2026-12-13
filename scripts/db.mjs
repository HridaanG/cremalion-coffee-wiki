import fs from 'node:fs';
import path from 'node:path';
import {
	exportDbSnapshot,
	getProseDir,
	openWikiDb,
	WIKI_CATEGORIES,
} from '../src/lib/wikiDb.mjs';
import { generateWikiArtifacts } from '../src/lib/wikiGenerator.mjs';

const ROAST_TIER_ORDER = [
	'Green Bean',
	'Coal',
	'French',
	'Medium-Dark',
	'City',
	'Nordic',
	'Ultralight',
];

function printHelp() {
	console.log(`
Coffee Compendium SQLite CLI (scripts/db.mjs)

Usage:
  npm run db -- sql "<QUERY>"
  npm run db -- tag add "<tag>" --where "<sql_where>"
  npm run db -- tag remove "<tag>" --where "<sql_where>"
  npm run db -- find [--where "<sql_where>"]
  npm run db -- scaffold <category> <slug> "<Title>"
  npm run db -- add-log --slug <slug> --handle "<handle>" --role "<role>" --brewer "<brewer>" --burr "<burr>" --water "<water>" --obs "<observation>" --adj "<adjustment>"
  npm run db -- stats

Examples:
  npm run db -- stats
  npm run db -- find --where "category = 'origins'"
  npm run db -- scaffold varietals pacamara "Pacamara"
  npm run db -- tag add "featured-origin" --where "category = 'origins'"
  npm run db -- tag remove "featured-origin" --where "category = 'origins'"
  npm run db -- sql "SELECT slug, title, category FROM entries WHERE roast_tier = 'Ultralight'"
`.trim());
}

function parseFlag(args, flagName) {
	const prefix = `${flagName}=`;
	for (let i = 0; i < args.length; i += 1) {
		const token = args[i];
		if (token === flagName) {
			return args[i + 1] ?? '';
		}
		if (token.startsWith(prefix)) {
			return token.slice(prefix.length);
		}
	}
	return null;
}

function stripSqlCommentsAndLiterals(sql) {
	let out = '';
	let i = 0;
	while (i < sql.length) {
		const ch = sql[i];
		const next = sql[i + 1];
		if (ch === '-' && next === '-') {
			while (i < sql.length && sql[i] !== '\n') i += 1;
			out += ' ';
			continue;
		}
		if (ch === '/' && next === '*') {
			i += 2;
			while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i += 1;
			i += 2;
			out += ' ';
			continue;
		}
		if (ch === "'" || ch === '"' || ch === '`') {
			const quote = ch;
			i += 1;
			while (i < sql.length) {
				if (sql[i] === quote) {
					if (sql[i + 1] === quote) {
						i += 2;
						continue;
					}
					i += 1;
					break;
				}
				i += 1;
			}
			out += ' ';
			continue;
		}
		out += ch;
		i += 1;
	}
	return out;
}

function countSqlStatements(sql) {
	const scrubbed = stripSqlCommentsAndLiterals(sql);
	return scrubbed
		.split(';')
		.map((s) => s.trim())
		.filter(Boolean).length;
}

function loadTagsMap(db) {
	const map = new Map();
	for (const row of db.prepare('SELECT slug, tag FROM entry_tags ORDER BY slug ASC, tag ASC').all()) {
		let list = map.get(row.slug);
		if (!list) {
			list = [];
			map.set(row.slug, list);
		}
		list.push(row.tag);
	}
	return map;
}

function syncSnapshotAndArtifacts(db, projectRoot) {
	const snapshot = exportDbSnapshot(db, projectRoot);
	const artifacts = generateWikiArtifacts(projectRoot);
	console.log(
		`[db] Snapshot updated (${snapshot.entryCount} entries, ${snapshot.changed ? 'changed' : 'unchanged'}): src/data/wiki-db.snapshot.json`
	);
	console.log(
		`[db] Synced ${artifacts.docCount} wiki entries and ${artifacts.poolCount} Cremalion pool records.`
	);
}

function handleSql(db, projectRoot, args) {
	const query = args.join(' ').trim();
	if (!query) {
		console.error('[db] Missing SQL query. Example: npm run db -- sql "SELECT count(*) FROM entries"');
		process.exit(1);
	}

	const scrubbed = stripSqlCommentsAndLiterals(query);
	const isWrite = /\b(INSERT|UPDATE|DELETE|REPLACE|ALTER|DROP|CREATE|VACUUM|REINDEX)\b/i.test(scrubbed);
	const hasReturning = /\bRETURNING\b/i.test(scrubbed);
	const stmtCount = countSqlStatements(query);

	if (!isWrite) {
		const rows = db.prepare(query).all();
		if (rows.length === 0) {
			console.log('(0 rows)');
			return;
		}
		console.table(rows);
		console.log(`(${rows.length} row${rows.length === 1 ? '' : 's'})`);
		return;
	}

	if (stmtCount > 1) {
		db.exec('BEGIN IMMEDIATE;');
		try {
			db.exec(query);
			db.exec('COMMIT;');
		} catch (error) {
			db.exec('ROLLBACK;');
			throw error;
		}
		console.log(`[db] Executed ${stmtCount} SQL statements successfully.`);
	} else if (hasReturning) {
		db.exec('BEGIN IMMEDIATE;');
		let rows = [];
		try {
			rows = db.prepare(query).all();
			db.exec('COMMIT;');
		} catch (error) {
			db.exec('ROLLBACK;');
			throw error;
		}
		if (rows.length > 0) console.table(rows);
		console.log(`[db] Write query returned ${rows.length} row(s).`);
	} else {
		const res = db.prepare(query).run();
		console.log(`[db] Write succeeded: ${res.changes} row(s) affected.`);
	}

	syncSnapshotAndArtifacts(db, projectRoot);
}

function handleTag(db, projectRoot, args) {
	const action = args[0];
	const tagName = args[1]?.trim();
	const whereClause = parseFlag(args.slice(2), '--where');

	if (!['add', 'remove'].includes(action) || !tagName || !whereClause || !whereClause.trim()) {
		console.error(
			'[db] Usage: npm run db -- tag <add|remove> "<tag>" --where "<sql_where>"'
		);
		process.exit(1);
	}

	const matched = db
		.prepare(`SELECT slug, title FROM entries WHERE (${whereClause}) ORDER BY slug ASC`)
		.all();

	if (matched.length === 0) {
		console.log(`[db] 0 entries matched WHERE (${whereClause}). No changes made.`);
		return;
	}

	let affected = 0;
	db.exec('BEGIN IMMEDIATE;');
	try {
		if (action === 'add') {
			const insertTag = db.prepare('INSERT OR IGNORE INTO entry_tags (slug, tag) VALUES (?, ?)');
			for (const row of matched) {
				const res = insertTag.run(row.slug, tagName);
				affected += Number(res.changes || 0);
			}
		} else {
			const deleteTag = db.prepare('DELETE FROM entry_tags WHERE slug = ? AND tag = ?');
			for (const row of matched) {
				const res = deleteTag.run(row.slug, tagName);
				affected += Number(res.changes || 0);
			}
		}
		db.exec('COMMIT;');
	} catch (error) {
		db.exec('ROLLBACK;');
		throw error;
	}

	console.log(
		`[db] Tag "${tagName}" ${action === 'add' ? 'added to' : 'removed from'} ${affected} of ${matched.length} matching entries.`
	);
	syncSnapshotAndArtifacts(db, projectRoot);
}

function handleFind(db, args) {
	const whereFlag = parseFlag(args, '--where');
	const whereClause = whereFlag && whereFlag.trim() ? whereFlag.trim() : '1 = 1';

	const rows = db
		.prepare(
			`SELECT slug, title, category, verified, is_keystone, reviewed_by, roast_tier
			 FROM entries
			 WHERE (${whereClause})
			 ORDER BY category ASC, slug ASC`
		)
		.all();

	if (rows.length === 0) {
		console.log(`[db] No entries matched WHERE (${whereClause}).`);
		return;
	}

	const tagsMap = loadTagsMap(db);
	const formatted = rows.map((row) => ({
		slug: row.slug,
		title: row.title,
		category: row.category,
		verified: Number(row.verified || 0),
		keystone: Number(row.is_keystone || 0),
		reviewed_by: row.reviewed_by,
		tags: (tagsMap.get(row.slug) || []).join(', '),
		roast_tier: row.roast_tier,
	}));

	console.table(formatted);
	console.log(`(${formatted.length} matching entr${formatted.length === 1 ? 'y' : 'ies'})`);
}

function handleStats(db, projectRoot) {
	const totalEntries = db.prepare('SELECT COUNT(*) AS count FROM entries').get().count;
	const verifiedEntries = db.prepare('SELECT COUNT(*) AS count FROM entries WHERE verified = 1').get().count;
	const keystoneEntries = db.prepare('SELECT COUNT(*) AS count FROM entries WHERE verified = 1 AND is_keystone = 1').get().count;
	const quarantinedEntries = totalEntries - verifiedEntries;
	const totalTagsLinks = db.prepare('SELECT COUNT(*) AS count FROM entry_tags').get().count;
	const distinctTags = db.prepare('SELECT COUNT(DISTINCT tag) AS count FROM entry_tags').get().count;
	const totalAliases = db.prepare('SELECT COUNT(*) AS count FROM aliases').get().count;
	const totalSpecs = db.prepare('SELECT COUNT(*) AS count FROM specs').get().count;
	const totalPrompts = db.prepare('SELECT COUNT(*) AS count FROM game_prompts').get().count;
	const totalCitations = db.prepare('SELECT COUNT(*) AS count FROM citations').get().count;
	const totalFieldLogs = db.prepare('SELECT COUNT(*) AS count FROM field_logs').get().count;

	const proseDir = getProseDir(projectRoot);
	const allSlugs = db.prepare('SELECT slug FROM entries').all();
	let prosePresent = 0;
	for (const row of allSlugs) {
		if (fs.existsSync(path.join(proseDir, `${row.slug}.md`))) {
			prosePresent += 1;
		}
	}

	console.log('\n=== CREMALION WIKI DATABASE STATS ===');
	console.log(`Total Entries      : ${totalEntries} (${verifiedEntries} verified, ${keystoneEntries} keystone, ${quarantinedEntries} quarantined)`);
	console.log(`Prose Coverage     : ${prosePresent} with Markdown prose, ${totalEntries - prosePresent} DB Spec Sheet fallback`);
	console.log(`Citations          : ${totalCitations}`);
	console.log(`Field Logs         : ${totalFieldLogs}`);
	console.log(`Aliases            : ${totalAliases}`);
	console.log(`Specs              : ${totalSpecs}`);
	console.log(`Game Prompts Links : ${totalPrompts}`);
	console.log(`Tag Assignments    : ${totalTagsLinks} (${distinctTags} unique tags)`);

	const catCounts = new Map(
		db
			.prepare('SELECT category, COUNT(*) AS count FROM entries GROUP BY category')
			.all()
			.map((r) => [r.category, r.count])
	);
	console.log('\n-- Entries by Category --');
	console.table(
		WIKI_CATEGORIES.map((category) => ({
			category,
			entries: catCounts.get(category) || 0,
		}))
	);

	const tierCounts = new Map(
		db
			.prepare('SELECT roast_tier, COUNT(*) AS count FROM entries GROUP BY roast_tier')
			.all()
			.map((r) => [r.roast_tier, r.count])
	);
	console.log('-- Cremalion Roast-Tier Distribution --');
	console.table(
		ROAST_TIER_ORDER.map((tier) => ({
			roast_tier: tier,
			entries: tierCounts.get(tier) || 0,
		}))
	);

	const tagRows = db
		.prepare(
			'SELECT tag, COUNT(*) AS count FROM entry_tags GROUP BY tag ORDER BY count DESC, tag ASC'
		)
		.all();
	console.log('-- Tag Breakdown --');
	if (tagRows.length === 0) {
		console.log('(no tags yet)');
	} else {
		console.table(tagRows);
	}
}

function loadDomainSchemas(projectRoot) {
	const schemaPath = path.join(projectRoot, 'src', 'data', 'domain-schemas.json');
	if (!fs.existsSync(schemaPath)) {
		console.error('[db] Missing src/data/domain-schemas.json.');
		process.exit(1);
	}
	return JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
}

function handleScaffold(db, projectRoot, args) {
	const category = (args[0] || '').trim().toLowerCase();
	const rawSlug = (args[1] || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
	const title = args.slice(2).join(' ').trim();

	if (!category || !rawSlug || !title) {
		console.error('[db] Usage: npm run db -- scaffold <category> <slug> "<Title>"');
		process.exit(1);
	}

	if (!WIKI_CATEGORIES.includes(category)) {
		console.error(
			`[db] Invalid category "${category}". Expected one of: ${WIKI_CATEGORIES.join(', ')}`
		);
		process.exit(1);
	}

	const domainSchemas = loadDomainSchemas(projectRoot);
	const catSchema = domainSchemas?.categories?.[category];
	const specKeys = Array.isArray(catSchema?.spec_keys) ? catSchema.spec_keys : [];
	const headings = Array.isArray(domainSchemas?.headings) ? domainSchemas.headings : [];
	if (specKeys.length === 0 || headings.length === 0) {
		console.error(`[db] Missing schema definition for "${category}" in src/data/domain-schemas.json.`);
		process.exit(1);
	}

	let bareSlug = rawSlug;
	if (rawSlug.startsWith(`${category}/`)) {
		bareSlug = rawSlug.slice(category.length + 1);
	} else if (rawSlug.includes('/')) {
		console.error(
			`[db] Slug "${rawSlug}" must be a bare slug (e.g., "pacamara") or prefixed with "${category}/".`
		);
		process.exit(1);
	}

	if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(bareSlug)) {
		console.error(
			`[db] Invalid slug "${bareSlug}". Use lowercase kebab-case alphanumeric characters.`
		);
		process.exit(1);
	}

	const dbSlug = `${category}/${bareSlug}`;
	const existing = db.prepare('SELECT slug FROM entries WHERE slug = ?').get(dbSlug);
	if (existing) {
		console.error(`[db] Entry "${dbSlug}" already exists in src/data/wiki.db.`);
		process.exit(1);
	}

	const proseDir = getProseDir(projectRoot);
	const prosePath = path.join(proseDir, category, `${bareSlug}.md`);
	if (fs.existsSync(prosePath)) {
		console.error(`[db] Prose file already exists: src/content/prose/${category}/${bareSlug}.md`);
		process.exit(1);
	}

	db.exec('BEGIN IMMEDIATE;');
	try {
		db.prepare(
			`INSERT INTO entries (
				slug, title, description, subtitle, primary_metric, category,
				roast_tier, roast_points, sponsored, shop_url,
				verified, primary_source_title, primary_source_url, source_excerpt,
				reviewed_by, is_keystone
			) VALUES (?, ?, '', NULL, NULL, ?, 'City', 60, 0, NULL, 0, '', '', '', 'pending', 0)`
		).run(dbSlug, title, category);

		const insertSpec = db.prepare(
			'INSERT INTO specs (slug, spec_key, spec_value) VALUES (?, ?, ?)'
		);
		for (const key of specKeys) {
			insertSpec.run(dbSlug, key, 'N/A');
		}
		db.exec('COMMIT;');
	} catch (error) {
		db.exec('ROLLBACK;');
		throw error;
	}

	fs.mkdirSync(path.dirname(prosePath), { recursive: true });
	const starterLines = [
		`**${title}** is a pending entry in the ${category} catalog awaiting primary-source extraction.`,
		'',
	];
	for (const heading of headings) {
		starterLines.push(heading, '', 'Pending primary-source documentation.', '');
	}
	starterLines.push(`> **Roaster's Margin Note:** Pending primary-source verification before publication.`);
	fs.writeFileSync(prosePath, `${starterLines.join('\n')}\n`, 'utf8');

	console.log(`[db] Scaffolded verified=0 entry "${dbSlug}" ("${title}") with ${specKeys.length} spec keys.`);
	console.log(`[db] Created starter prose file: src/content/prose/${category}/${bareSlug}.md`);
	syncSnapshotAndArtifacts(db, projectRoot);
}

function handleAddLog(db, projectRoot, args) {
	const rawSlug = (parseFlag(args, '--slug') || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
	const rawHandle = (parseFlag(args, '--handle') || '').trim().replace(/^@+/, '');
	const role = (parseFlag(args, '--role') || '').trim() || null;
	const brewer = (parseFlag(args, '--brewer') || '').trim() || null;
	const burrType = (parseFlag(args, '--burr') || '').trim() || null;
	const waterProfile = (parseFlag(args, '--water') || '').trim() || null;
	const observation = (parseFlag(args, '--obs') || '').trim();
	const adjustment = (parseFlag(args, '--adj') || '').trim();
	const verifiedRaw = parseFlag(args, '--verified');
	const verifiedCount = verifiedRaw !== null ? Math.max(1, Number.parseInt(verifiedRaw, 10) || 1) : 1;

	if (!rawSlug || !rawHandle || !observation || !adjustment) {
		console.error(
			'[db] Usage: npm run db -- add-log --slug <slug> --handle "<handle>" [--role "<role>"] [--brewer "<brewer>"] [--burr "<burr>"] [--water "<water>"] --obs "<observation>" --adj "<adjustment>"'
		);
		process.exit(1);
	}

	const entry = db.prepare('SELECT slug, title FROM entries WHERE slug = ?').get(rawSlug);
	if (!entry) {
		console.error(`[db] Entry slug "${rawSlug}" does not exist in src/data/wiki.db.`);
		process.exit(1);
	}

	const createdAt = new Date().toISOString();
	const res = db
		.prepare(
			`INSERT INTO field_logs (
				slug, contributor_handle, contributor_role, brewer, burr_type, water_profile,
				observation, adjustment, verified_count, created_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(
			entry.slug,
			rawHandle,
			role,
			brewer,
			burrType,
			waterProfile,
			observation,
			adjustment,
			verifiedCount,
			createdAt
		);

	console.log(
		`[db] Added field log #${res.lastInsertRowid} for "${entry.slug}" (${entry.title}) by @${rawHandle}.`
	);
	syncSnapshotAndArtifacts(db, projectRoot);
}

function main() {
	const rawArgs = process.argv.slice(2).filter((arg, idx) => !(idx === 0 && arg === '--'));
	const command = rawArgs[0];

	if (!command || command === 'help' || command === '--help' || command === '-h') {
		printHelp();
		return;
	}

	const projectRoot = process.cwd();
	const db = openWikiDb(projectRoot, { initialize: false });
	if (!db) {
		console.error(
			'[db] src/data/wiki.db does not exist yet. Run `node scripts/migrate-to-sqlite.mjs` first.'
		);
		process.exit(1);
	}

	try {
		switch (command) {
			case 'sql':
				handleSql(db, projectRoot, rawArgs.slice(1));
				break;
			case 'tag':
				handleTag(db, projectRoot, rawArgs.slice(1));
				break;
			case 'find':
				handleFind(db, rawArgs.slice(1));
				break;
			case 'scaffold':
				handleScaffold(db, projectRoot, rawArgs.slice(1));
				break;
			case 'add-log':
				handleAddLog(db, projectRoot, rawArgs.slice(1));
				break;
			case 'stats':
				handleStats(db, projectRoot);
				break;
			default:
				console.error(`[db] Unknown subcommand "${command}".`);
				printHelp();
				process.exit(1);
		}
	} finally {
		db.close();
	}
}

main();
