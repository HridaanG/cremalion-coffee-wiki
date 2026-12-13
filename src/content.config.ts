import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineCollection } from 'astro:content';
import { glob, type DataStore, type Loader, type LoaderContext } from 'astro/loaders';
import { z } from 'astro/zod';
import { docsSchema } from '@astrojs/starlight/schema';
import {
	getDbPath,
	getProseDir,
	loadAllWikiEntries,
	readProseOrFallback,
} from './lib/wikiDb.mjs';
import { syncArtifactsFromEntries } from './lib/wikiGenerator.mjs';

interface CitationRow {
	ref_num: number;
	source_title: string;
	deep_url: string;
	locator: string;
	verbatim_quote: string;
}

interface SqliteWikiRow {
	slug: string;
	title: string;
	description: string;
	subtitle?: string;
	primary_metric?: string;
	category: string;
	roast_tier: string;
	roast_points: number;
	sponsored: boolean;
	shop_url?: string;
	updated_at: string | null;
	verified: number;
	primary_source_title: string;
	primary_source_url: string;
	source_excerpt: string;
	reviewed_by: string;
	is_keystone: number;
	tags: string[];
	aliases: string[];
	specs: Record<string, string>;
	prompts: string[];
	citations: CitationRow[];
}

function escapeHtmlText(str: string): string {
	return String(str)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

function escapeHtmlAttr(str: string): string {
	return escapeHtmlText(str).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function injectDbCitationsIntoRenderedHtml(
	rendered: { html: string; metadata?: Record<string, unknown> },
	citations: CitationRow[]
) {
	if (!citations || citations.length === 0) return rendered;
	const sorted = [...citations].sort((a, b) => a.ref_num - b.ref_num);
	const byNum = new Map<number, CitationRow>(sorted.map((c) => [Number(c.ref_num), c]));
	const occCount = new Map<number, number>();
	const protectedTags = new Set(['code', 'pre', 'a', 'script', 'style']);
	let protectedDepth = 0;

	const tokens = rendered.html.split(/(<[^>]+>)/g);
	const transformedHtml = tokens
		.map((tok) => {
			if (tok.startsWith('<')) {
				const tagMatch = tok.match(/^<\s*(\/?)\s*([a-zA-Z0-9-]+)/);
				if (tagMatch) {
					const isClose = tagMatch[1] === '/';
					const tagName = tagMatch[2].toLowerCase();
					const selfClosing = tok.endsWith('/>');
					if (protectedTags.has(tagName) && !selfClosing) {
						protectedDepth = isClose ? Math.max(0, protectedDepth - 1) : protectedDepth + 1;
					}
				}
				return tok;
			}
			if (protectedDepth > 0 || (!tok.includes('[') && !tok.includes(']'))) {
				return tok;
			}
			return tok.replace(
				/\[\^([0-9]+)\]|(?<![!\[])\[([0-9]+)\](?![\(:[\]])/g,
				(full, caretNum, bracketNum) => {
					const num = Number(caretNum ?? bracketNum);
					const c = byNum.get(num);
					if (!c) return full;
					const nextCount = (occCount.get(num) || 0) + 1;
					occCount.set(num, nextCount);
					const citeId = nextCount === 1 ? `cite-${num}` : `cite-${num}-${nextCount}`;
					const locHtml = c.locator
						? `<span class="cite-preview__locator">${escapeHtmlText(c.locator)}</span>`
						: '';
					return (
						`<span class="wiki-cite-wrap">` +
						`<sup class="wiki-cite"><a id="${citeId}" href="#ref-${num}" class="cite-sup" data-ref="${num}">[${num}]</a></sup>` +
						`<span class="cite-preview" role="tooltip">` +
						`<span class="cite-preview__title">${escapeHtmlText(c.source_title)}</span>` +
						locHtml +
						`<span class="cite-preview__quote">“${escapeHtmlText(c.verbatim_quote)}”</span>` +
						`</span>` +
						`</span>`
					);
				}
			);
		})
		.join('');

	const refItemsHtml = sorted
		.map((c) => {
			const locSpan = c.locator
				? `<span class="wiki-ref-locator">${escapeHtmlText(c.locator)}</span>`
				: '';
			return (
				`<li id="ref-${c.ref_num}" class="wiki-ref-item">` +
				`<a href="#cite-${c.ref_num}" class="wiki-ref-back" aria-label="Jump back to citation ${c.ref_num}">^</a>` +
				`<span class="wiki-ref-body">` +
				`<a href="${escapeHtmlAttr(c.deep_url)}" target="_blank" rel="noopener noreferrer" class="wiki-ref-ext">${escapeHtmlText(c.source_title)} ↗</a>` +
				locSpan +
				`<span class="wiki-ref-quote">“${escapeHtmlText(c.verbatim_quote)}”</span>` +
				`</span>` +
				`</li>`
			);
		})
		.join('');

	const refsSection =
		`\n<section class="wiki-references-section" aria-label="References">` +
		`<h2 id="references" class="wiki-references__heading">References</h2>` +
		`<ol class="wiki-references">${refItemsHtml}</ol>` +
		`</section>`;

	const nextMetadata = rendered.metadata ? { ...rendered.metadata } : {};
	const existingHeadings = Array.isArray(nextMetadata.headings)
		? [...(nextMetadata.headings as Array<{ depth: number; slug: string; text: string }>)]
		: [];
	if (!existingHeadings.some((h) => h.slug === 'references')) {
		existingHeadings.push({ depth: 2, slug: 'references', text: 'References' });
	}
	nextMetadata.headings = existingHeadings;

	return {
		...rendered,
		html: `${transformedHtml}${refsSection}`,
		metadata: nextMetadata,
	};
}

function sqliteDocsLoader(): Loader {
	return {
		name: 'cremalion-sqlite-docs-loader',
		load: async (context: LoaderContext) => {
			const projectRoot = fileURLToPath(context.config.root);
			const dbPath = getDbPath(projectRoot);
			const proseDir = getProseDir(projectRoot);
			let syncing = false;
			let pendingResync = false;

			async function syncAll(syncMdx: boolean) {
				const { dbExists, entries } = loadAllWikiEntries(projectRoot, { onlyVerified: true }) as {
					dbExists: boolean;
					entries: SqliteWikiRow[];
				};
				const sqliteSlugSet = new Set(entries.map((entry) => entry.slug));

				if (syncMdx) {
					// Preserve SQLite entries across glob's untouched cleanup so digest caching still works.
					const mdxStore: DataStore = {
						...context.store,
						keys: () => Array.from(context.store.keys()).filter((id) => !sqliteSlugSet.has(id)),
						entries: () =>
							Array.from(context.store.entries()).filter(([id]) => !sqliteSlugSet.has(id)),
						delete: (key: string) => {
							if (sqliteSlugSet.has(key)) return false;
							return context.store.delete(key);
						},
					};

					const mdxLoader = glob({
						base: new URL('./src/content/docs/', context.config.root),
						pattern: '**/[^_]*.mdx',
					});
					await mdxLoader.load({ ...context, store: mdxStore });
				}

				if (!dbExists) {
					return;
				}

				const resolvedForArtifacts: Array<SqliteWikiRow & { body: string }> = [];
				const batchSize = 16;

				for (let i = 0; i < entries.length; i += batchSize) {
					const chunk = entries.slice(i, i + batchSize);
					await Promise.all(
						chunk.map(async (entry) => {
							const { body: markdownBody } = readProseOrFallback(projectRoot, entry);
							const virtualFilePath = `src/content/docs/${entry.slug}.md`;

							// Keep game metadata (roast_tier, roast_points, prompts) strictly out of wiki entry.data.
							const publicData: Record<string, unknown> = {
								title: entry.title,
								description: entry.description || undefined,
								subtitle: entry.subtitle || undefined,
								primary_metric: entry.primary_metric || undefined,
								category: entry.category,
								tags: entry.tags,
								aliases: entry.aliases,
								specs:
									entry.specs && Object.keys(entry.specs).length > 0
										? entry.specs
										: undefined,
								sponsored: entry.sponsored,
								shop_url: entry.shop_url || undefined,
								primary_source_title: entry.primary_source_title || undefined,
								primary_source_url: entry.primary_source_url || undefined,
								source_excerpt: entry.source_excerpt || undefined,
								reviewed_by: entry.reviewed_by || undefined,
								updated_at: entry.updated_at || undefined,
								is_keystone: Boolean(entry.is_keystone),
								citation_count: Array.isArray(entry.citations) ? entry.citations.length : 0,
							};

							const digest = context.generateDigest(
								JSON.stringify({
									base: context.config.base,
									data: publicData,
									body: markdownBody,
									citations: entry.citations || [],
								})
							);

							const existing = context.store.get(entry.slug);
							if (
								!existing ||
								existing.digest !== digest ||
								existing.filePath !== virtualFilePath
							) {
								const parsedData = await context.parseData({
									id: entry.slug,
									data: publicData,
									filePath: virtualFilePath,
								});
								const baseRendered = await context.renderMarkdown(markdownBody);
								const rendered = injectDbCitationsIntoRenderedHtml(
									baseRendered,
									entry.citations || []
								);
								context.store.set({
									id: entry.slug,
									data: parsedData,
									body: markdownBody,
									filePath: virtualFilePath,
									digest,
									rendered,
								});
							}

							resolvedForArtifacts.push({
								...entry,
								body: markdownBody,
							});
						})
					);
				}

				// Remove entries deleted from SQLite (preserving live .mdx entries such as index & play).
				for (const key of Array.from(context.store.keys())) {
					const stored = context.store.get(key);
					const isMdx = Boolean(stored?.filePath?.endsWith('.mdx'));
					if (!isMdx && !sqliteSlugSet.has(key)) {
						context.store.delete(key);
					}
				}

				syncArtifactsFromEntries(projectRoot, resolvedForArtifacts);
			}

			async function runResync() {
				if (syncing) {
					pendingResync = true;
					return;
				}
				syncing = true;
				try {
					do {
						pendingResync = false;
						await syncAll(false);
					} while (pendingResync);
				} catch (error) {
					const message = error instanceof Error ? error.message : String(error);
					context.logger.error(`Failed to reload SQLite wiki entries: ${message}`);
				} finally {
					syncing = false;
				}
			}

			await syncAll(true);

			if (context.watcher) {
				if (fs.existsSync(dbPath)) context.watcher.add(dbPath);
				if (fs.existsSync(proseDir)) context.watcher.add(proseDir);

				const resolvedDbPath = path.resolve(dbPath);
				const resolvedProseDir = path.resolve(proseDir);
				const onFsEvent = (changedPath: string) => {
					const resolved = path.resolve(changedPath);
					if (
						resolved === resolvedDbPath ||
						resolved.startsWith(`${resolvedProseDir}${path.sep}`)
					) {
						void runResync();
					}
				};

				context.watcher.on('change', onFsEvent);
				context.watcher.on('add', onFsEvent);
				context.watcher.on('unlink', onFsEvent);
			}
		},
	};
}

export const collections = {
	docs: defineCollection({
		loader: sqliteDocsLoader(),
		schema: docsSchema({
			extend: z.object({
				category: z
					.enum([
						'varietals',
						'processing',
						'brewing',
						'science',
						'origins',
						'roasters',
						'notes',
					])
					.optional(),
				tags: z.array(z.string()).default([]),
				aliases: z.array(z.string()).default([]),
				specs: z.record(z.string(), z.string()).optional(),
				sponsored: z.boolean().default(false),
				shop_url: z.string().optional(),
				subtitle: z.string().optional(),
				primary_metric: z.string().optional(),
				primary_source_title: z.string().optional(),
				primary_source_url: z.string().optional(),
				source_excerpt: z.string().optional(),
				reviewed_by: z.string().optional(),
				updated_at: z.string().optional(),
				is_keystone: z.boolean().default(false),
				citation_count: z.number().default(0),
			}),
		}),
	}),
};
