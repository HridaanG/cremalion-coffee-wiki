import { execSync } from 'node:child_process';
import fs from 'node:fs';
import {
	loadAllWikiEntries,
	readProseOrFallback,
	stripYamlFrontmatter,
} from '../src/lib/wikiDb.mjs';

const BLOCKED_URL_PATTERNS = [
	'example.com',
	'example.org',
	'example.net',
	'localhost',
	'127.0.0.1',
	'doi.org/10.1234',
	'10.1234/',
	'10.0000',
	'placeholder',
	'your-domain',
];

const BANNED_PROSE_REGEX =
	/\b(delve|delves|delved|delving|testament|testaments|symphony|symphonies|tapestry|tapestries|elevate|elevates|elevated|elevating|renowned|exquisite|exquisitely|unlock|unlocks|unlocked|unlocking|landscape|landscapes|beacon|beacons|celebrated|legendary|prized|vibrant|not just\b|whether you are)\b/i;

function readBaselineVerifiedCount(projectRoot) {
	try {
		const raw = execSync('git show HEAD:src/data/wiki-db.snapshot.json', {
			cwd: projectRoot,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore'],
		});
		const parsed = JSON.parse(raw);
		const entries = Array.isArray(parsed?.entries) ? parsed.entries : [];
		const hasVerificationSchema = entries.some((e) =>
			Object.prototype.hasOwnProperty.call(e, 'verified')
		);
		if (!hasVerificationSchema) {
			return { hasVerificationSchema: false, baselineCount: 0 };
		}
		const count = entries.filter((e) => Number(e.verified || 0) === 1).length;
		return { hasVerificationSchema: true, baselineCount: count };
	} catch {
		return { hasVerificationSchema: false, baselineCount: 0 };
	}
}

function checkFootnotes(rawBody) {
	const cleaned = stripYamlFrontmatter(rawBody);
	const defIds = new Set();
	const defCounts = new Map();
	const refIds = new Set();
	const refRegex = /\[\^([A-Za-z0-9_-]+)\](?!:)/g;
	const defRegex = /^\[\^([A-Za-z0-9_-]+)\]:/gm;

	for (const match of cleaned.matchAll(defRegex)) {
		const id = match[1];
		defIds.add(id);
		defCounts.set(id, (defCounts.get(id) || 0) + 1);
	}
	for (const match of cleaned.matchAll(refRegex)) {
		refIds.add(match[1]);
	}

	const errors = [];
	for (const [id, count] of defCounts.entries()) {
		if (count > 1) {
			errors.push(`Duplicate footnote definition [^${id}]`);
		}
	}
	for (const refId of refIds) {
		if (!defIds.has(refId)) {
			errors.push(`Inline footnote [^${refId}] is missing matching definition [^${refId}]:`);
		}
	}
	for (const defId of defIds) {
		if (!refIds.has(defId)) {
			errors.push(`Unused footnote definition [^${defId}]: is never cited inline`);
		}
	}
	return errors;
}

function main() {
	const projectRoot = process.cwd();
	const { dbExists, entries } = loadAllWikiEntries(projectRoot);
	if (!dbExists) {
		console.error('[verify-sources] FAIL: src/data/wiki.db not found.');
		process.exit(1);
	}

	const verifiedEntries = entries.filter((e) => Number(e.verified || 0) === 1);
	const quarantinedCount = entries.length - verifiedEntries.length;
	const verifiedSlugSet = new Set(verifiedEntries.map((e) => e.slug));
	const failures = [];

	// Rule 5: Detect >10 newly verified entries in one commit without explicit override.
	const { hasVerificationSchema, baselineCount } = readBaselineVerifiedCount(projectRoot);
	const verifiedDelta = verifiedEntries.length - baselineCount;
	if (
		hasVerificationSchema &&
		verifiedDelta > 10 &&
		process.env.ALLOW_BULK_VERIFY !== '1'
	) {
		failures.push(
			`Bulk verification guard triggered: verified=1 count jumped by +${verifiedDelta} (${baselineCount} -> ${verifiedEntries.length}). Set ALLOW_BULK_VERIFY=1 only for audited bulk imports.`
		);
	}

	for (const entry of verifiedEntries) {
		const url = String(entry.primary_source_url || '').trim();
		const title = String(entry.primary_source_title || '').trim();
		const excerpt = String(entry.source_excerpt || '').trim();

		// Rule 1: Valid HTTPS primary source URL without placeholder/hallucinated domains.
		if (!url.startsWith('https://')) {
			failures.push(`${entry.slug}: primary_source_url must start with https:// (got "${url}")`);
		} else {
			const lowerUrl = url.toLowerCase();
			for (const blocked of BLOCKED_URL_PATTERNS) {
				if (lowerUrl.includes(blocked)) {
					failures.push(
						`${entry.slug}: primary_source_url contains blocked domain/pattern "${blocked}" (${url})`
					);
				}
			}
		}

		if (!title) {
			failures.push(`${entry.slug}: primary_source_title is empty`);
		}

		// Rule 2: Verbatim excerpt >= 30 chars.
		if (excerpt.length < 30) {
			failures.push(
				`${entry.slug}: source_excerpt is too short (${excerpt.length} chars, minimum 30 required)`
			);
		}

		// Check description & excerpt for em dashes / banned filler words.
		if (/—|--/.test(entry.description || '')) {
			failures.push(`${entry.slug}: DB description contains em dash or double hyphen`);
		}
		const descBanned = (entry.description || '').match(BANNED_PROSE_REGEX);
		if (descBanned) {
			failures.push(`${entry.slug}: DB description contains banned term "${descBanned[0]}"`);
		}

		// Rule 3 & 4: Verify prose file, banned terms, em dashes, footnotes, and verified internal links.
		const proseRes = readProseOrFallback(projectRoot, entry);
		if (!proseRes.hasProseFile || !fs.existsSync(proseRes.prosePath)) {
			failures.push(`${entry.slug}: missing prose Markdown file src/content/prose/${entry.slug}.md`);
			continue;
		}
		const rawProse = fs.readFileSync(proseRes.prosePath, 'utf8');
		if (rawProse.startsWith('---')) {
			failures.push(`${entry.slug}: prose file must not contain YAML frontmatter`);
		}
		if (rawProse.includes('—')) {
			failures.push(`${entry.slug}: prose contains forbidden em dash (—)`);
		}
		for (const line of rawProse.split(/\r?\n/)) {
			const cleanLine = line.replace(/\|\s*:?---+:?\s*/g, '').replace(/^---+$/, '');
			if (cleanLine.includes('--')) {
				failures.push(`${entry.slug}: prose contains forbidden double hyphen (--) in "${line.trim()}"`);
			}
		}
		const proseBanned = rawProse.match(BANNED_PROSE_REGEX);
		if (proseBanned) {
			failures.push(`${entry.slug}: prose contains banned AI filler word "${proseBanned[0]}"`);
		}

		const fnErrors = checkFootnotes(rawProse);
		for (const err of fnErrors) {
			failures.push(`${entry.slug}: ${err}`);
		}

		for (const m of rawProse.matchAll(/\]\(\/([a-z0-9-]+\/[a-z0-9-]+)\/\)/g)) {
			if (!verifiedSlugSet.has(m[1])) {
				failures.push(
					`${entry.slug}: links to unverified/quarantined entry "/${m[1]}/"`
				);
			}
		}
	}

	if (failures.length > 0) {
		console.error(`\n[verify-sources] FAILED (${failures.length} violation${failures.length === 1 ? '' : 's'}):`);
		for (const f of failures) {
			console.error(`  - ${f}`);
		}
		process.exit(1);
	}

	console.log(
		`[verify-sources] PASS: ${verifiedEntries.length} verified entries checked (${quarantinedCount} quarantined entries excluded from build).`
	);
}

main();
