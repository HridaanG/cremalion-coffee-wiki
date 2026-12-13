import fs from 'node:fs';
import path from 'node:path';
import { loadAllWikiEntries } from '../src/lib/wikiDb.mjs';

const MAX_SINGLE_FILE_BYTES = 5 * 1024 * 1024; // 5 MiB hard ceiling (well under Cloudflare 25 MiB)
const WARN_FILE_COUNT = 15000;
const MAX_FILE_COUNT = 19000;

function walkFiles(dir, rootDir, out = []) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			walkFiles(fullPath, rootDir, out);
		} else if (entry.isFile()) {
			const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
			const stat = fs.statSync(fullPath);
			out.push({ fullPath, relPath, size: stat.size });
		}
	}
	return out;
}

function main() {
	const projectRoot = process.cwd();
	const distDir = path.join(projectRoot, 'dist');
	if (!fs.existsSync(distDir)) {
		console.error('[audit-dist] FAIL: dist/ directory not found.');
		process.exit(1);
	}

	const { dbExists, entries } = loadAllWikiEntries(projectRoot);
	if (!dbExists) {
		console.error('[audit-dist] FAIL: src/data/wiki.db not found.');
		process.exit(1);
	}

	const quarantinedSlugs = entries
		.filter((e) => Number(e.verified || 0) !== 1)
		.map((e) => String(e.slug).replace(/^\/+|\/+$/g, ''));

	const files = walkFiles(distDir, distDir);
	const failures = [];

	if (files.length > MAX_FILE_COUNT) {
		failures.push(
			`Total file count in dist/ is ${files.length}, exceeding hard limit of ${MAX_FILE_COUNT}.`
		);
	} else if (files.length > WARN_FILE_COUNT) {
		console.warn(
			`[audit-dist] WARN: Total file count in dist/ is ${files.length} (warning threshold: ${WARN_FILE_COUNT}).`
		);
	}

	for (const file of files) {
		const lowerRel = file.relPath.toLowerCase();
		const baseName = path.posix.basename(lowerRel);

		if (
			baseName === 'wiki.db' ||
			baseName === 'wiki-db.snapshot.json' ||
			lowerRel.split('/').includes('.cache')
		) {
			failures.push(`Forbidden internal artifact leaked into dist/: ${file.relPath}`);
		}

		for (const qSlug of quarantinedSlugs) {
			if (
				lowerRel === `${qSlug}.html` ||
				lowerRel === `${qSlug}/index.html` ||
				lowerRel.startsWith(`${qSlug}/`)
			) {
				failures.push(`Quarantined (verified=0) slug "${qSlug}" leaked into dist/: ${file.relPath}`);
			}
		}

		if (file.size > MAX_SINGLE_FILE_BYTES) {
			const mib = (file.size / (1024 * 1024)).toFixed(2);
			failures.push(
				`File exceeds 5 MiB ceiling (${mib} MiB): ${file.relPath}`
			);
		}
	}

	if (failures.length > 0) {
		console.error(`\n[audit-dist] FAILED (${failures.length} violation${failures.length === 1 ? '' : 's'}):`);
		for (const f of failures) {
			console.error(`  - ${f}`);
		}
		process.exit(1);
	}

	const largest = files.reduce(
		(max, f) => (f.size > max.size ? f : max),
		{ relPath: 'none', size: 0 }
	);
	const largestKiB = (largest.size / 1024).toFixed(1);
	console.log(
		`[audit-dist] PASS: ${files.length} files audited in dist/ (0 leaks, 0 quarantined slugs, largest file ${largestKiB} KiB: ${largest.relPath}).`
	);
}

main();
