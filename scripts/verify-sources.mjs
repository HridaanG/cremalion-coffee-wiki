import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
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

function stripCode(markdown) {
	return markdown
		.replace(/```[\s\S]*?```/g, '')
		.replace(/~~~[\s\S]*?~~~/g, '')
		.replace(/`[^`\n]+`/g, '');
}

function validateDeepUrl(rawUrl, contextLabel) {
	const url = String(rawUrl || '').trim();
	if (!url.startsWith('https://')) {
		return `${contextLabel}: URL must start with https:// (got "${url}")`;
	}
	const lowerUrl = url.toLowerCase();
	for (const blocked of BLOCKED_URL_PATTERNS) {
		if (lowerUrl.includes(blocked)) {
			return `${contextLabel}: URL contains blocked domain/pattern "${blocked}" (${url})`;
		}
	}
	let parsed;
	try {
		parsed = new URL(url);
	} catch {
		return `${contextLabel}: URL is malformed (${url})`;
	}
	if (parsed.pathname === '/' || parsed.pathname === '') {
		return `${contextLabel}: URL points to a root homepage instead of a specific subpage, DOI, or PDF (${url})`;
	}
	return null;
}

function extractInlineCitationNums(rawBody) {
	const cleaned = stripCode(stripYamlFrontmatter(rawBody));
	const legacyDefRegex = /^\[\^([A-Za-z0-9_-]+)\]:/gm;
	const legacyDefs = [];
	for (const match of cleaned.matchAll(legacyDefRegex)) {
		legacyDefs.push(match[1]);
	}

	const refNums = new Set();
	// Matches [^1] or standalone [1] (excluding link definitions [1]: or links [1](...) or [1][...])
	const inlineRegex = /\[\^([0-9]+)\](?!:)|(?<![!\[])\[([0-9]+)\](?![\(:[\]])/g;
	for (const match of cleaned.matchAll(inlineRegex)) {
		const num = Number(match[1] ?? match[2]);
		if (Number.isInteger(num) && num > 0) {
			refNums.add(num);
		}
	}

	return { refNums, legacyDefs };
}

function checkCitationsIntegrity(entry, rawBody) {
	const errors = [];
	const citations = Array.isArray(entry.citations) ? entry.citations : [];
	if (citations.length === 0) {
		errors.push('Missing citations rows in SQLite `citations` table');
	}

	const dbRefNums = new Set();
	for (const c of citations) {
		const num = Number(c.ref_num);
		if (!Number.isInteger(num) || num <= 0) {
			errors.push(`Invalid citation ref_num "${c.ref_num}"`);
			continue;
		}
		if (dbRefNums.has(num)) {
			errors.push(`Duplicate citation row in DB for ref_num=${num}`);
		}
		dbRefNums.add(num);

		const urlError = validateDeepUrl(c.deep_url, `${entry.slug} citation [${num}]`);
		if (urlError) {
			errors.push(urlError.replace(`${entry.slug}: `, ''));
		}

		const srcTitle = String(c.source_title || '').trim();
		const locator = String(c.locator || '').trim();
		const quote = String(c.verbatim_quote || '').trim();
		if (!srcTitle) {
			errors.push(`Citation [${num}] is missing source_title`);
		}
		if (quote.length < 20) {
			errors.push(`Citation [${num}] verbatim_quote is too short (${quote.length} chars, minimum 20)`);
		}
		for (const [field, val] of [
			['source_title', srcTitle],
			['locator', locator],
			['verbatim_quote', quote],
		]) {
			if (!val) continue;
			if (/—|--/.test(val)) {
				errors.push(`Citation [${num}] ${field} contains forbidden em dash or double hyphen`);
			}
		}
	}

	const { refNums: inlineNums, legacyDefs } = extractInlineCitationNums(rawBody);
	if (legacyDefs.length > 0) {
		errors.push(
			`Prose contains legacy Markdown footnote definitions (${legacyDefs.map((id) => `[^${id}]:`).join(', ')}); store footnotes strictly in the SQLite citations table`
		);
	}
	for (const num of inlineNums) {
		if (!dbRefNums.has(num)) {
			errors.push(`Inline citation [${num}] has no matching row in SQLite citations table`);
		}
	}
	for (const num of dbRefNums) {
		if (!inlineNums.has(num)) {
			errors.push(`Citation row [${num}] in SQLite citations table is never cited inline in prose`);
		}
	}
	return errors;
}

function loadDomainSchemas(projectRoot) {
	const schemaPath = path.join(projectRoot, 'src', 'data', 'domain-schemas.json');
	if (!fs.existsSync(schemaPath)) {
		console.error('[verify-sources] FAIL: src/data/domain-schemas.json not found.');
		process.exit(1);
	}
	return JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
}

function checkDomainSchemaCompliance(entry, rawProse, domainSchemas) {
	const errors = [];
	const catSchema = domainSchemas?.categories?.[entry.category];
	if (!catSchema || !Array.isArray(catSchema.spec_keys)) {
		errors.push(`category "${entry.category}" is missing from src/data/domain-schemas.json`);
		return errors;
	}

	const allowedKeys = new Set(catSchema.spec_keys);
	for (const key of Object.keys(entry.specs || {})) {
		if (!allowedKeys.has(key)) {
			errors.push(
				`spec_key "${key}" is outside "${entry.category}" whitelist in domain-schemas.json`
			);
		}
	}

	const requiredHeadings = Array.isArray(domainSchemas?.headings) ? domainSchemas.headings : [];
	const proseWithoutCode = stripCode(stripYamlFrontmatter(rawProse));
	const foundH2 = [];
	for (const match of proseWithoutCode.matchAll(/^##(?!#)\s+(.+?)\s*$/gm)) {
		foundH2.push(`## ${match[1].trim()}`);
	}

	const missing = requiredHeadings.filter((h) => !foundH2.includes(h));
	for (const h of missing) {
		errors.push(`prose is missing mandatory universal heading "${h}"`);
	}

	const extra = foundH2.filter((h) => !requiredHeadings.includes(h));
	for (const h of extra) {
		errors.push(`prose contains non-universal H2 heading "${h}" (use ### for subheadings)`);
	}

	if (missing.length === 0) {
		const counts = new Map();
		for (const h of foundH2) {
			if (requiredHeadings.includes(h)) {
				counts.set(h, (counts.get(h) || 0) + 1);
			}
		}
		for (const [h, count] of counts.entries()) {
			if (count > 1) {
				errors.push(`prose contains duplicate universal heading "${h}"`);
			}
		}

		const universalFound = foundH2.filter((h) => requiredHeadings.includes(h));
		const expectedOrder = requiredHeadings.join(' -> ');
		const actualOrder = universalFound.join(' -> ');
		if (
			universalFound.length === requiredHeadings.length &&
			actualOrder !== expectedOrder
		) {
			errors.push(
				`prose universal headings are out of order (expected "${expectedOrder}", got "${actualOrder}")`
			);
		}
	}

	return errors;
}

function main() {
	const projectRoot = process.cwd();
	const domainSchemas = loadDomainSchemas(projectRoot);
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

		// Rule 1: Valid HTTPS deep primary source URL without placeholder/hallucinated domains or root homepages.
		const primaryUrlError = validateDeepUrl(url, `${entry.slug} primary_source_url`);
		if (primaryUrlError) {
			failures.push(primaryUrlError);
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

		const citationErrors = checkCitationsIntegrity(entry, rawProse);
		for (const err of citationErrors) {
			failures.push(`${entry.slug}: ${err}`);
		}

		const schemaErrors = checkDomainSchemaCompliance(entry, rawProse, domainSchemas);
		for (const err of schemaErrors) {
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
