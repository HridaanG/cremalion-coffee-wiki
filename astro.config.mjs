// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';
import { generateWikiArtifacts } from './src/lib/wikiGenerator.mjs';

const isCloudflarePages = Boolean(process.env.CF_PAGES);
const githubRepo = process.env.GITHUB_REPOSITORY;
let site = process.env.CF_PAGES_URL || 'http://localhost:4321';
let base = '/';

if (!isCloudflarePages && githubRepo && githubRepo.includes('/')) {
	const [owner, repo] = githubRepo.split('/');
	site = `https://${owner}.github.io`;
	base = repo.endsWith('.github.io') ? '/' : `/${repo}`;
}

const normalizedBase = base === '/' ? '' : base.replace(/\/$/, '');

/**
 * Recursively clones a Sätteri HAST stub into mutable plain HAST objects for tree rewrites.
 * @param {any} node
 * @returns {any}
 */
function cloneHast(node) {
	if (!node || typeof node !== 'object') return node;
	if (node.type === 'text') return { type: 'text', value: String(node.value || '') };
	if (node.type === 'element') {
		const props = { ...(node.properties || {}) };
		if (Array.isArray(props.className)) props.className = [...props.className];
		return {
			type: 'element',
			tagName: node.tagName,
			properties: props,
			children: (node.children || []).map(cloneHast),
		};
	}
	return { ...node, ...(node.children ? { children: node.children.map(cloneHast) } : {}) };
}

/**
 * Sätteri HAST plugin converting GFM footnotes into Wikipedia-style `[1]` superscripts,
 * a visible numbered References section, and leading `^` return links.
 */
function satteriWikipediaFootnotesPlugin() {
	return {
		name: 'cremalion-wikipedia-footnotes',
		element: [
			{
				filter: ['sup'],
				/** @param {any} node @param {any} ctx */
				visit(node, ctx) {
					const refLink = (node.children || []).find(
						/** @param {any} c */
						(c) =>
							c.type === 'element' &&
							c.tagName === 'a' &&
							c.properties?.dataFootnoteRef !== undefined
					);
					if (!refLink) return;
					const numText = ctx.textContent(refLink).trim();
					const cloned = cloneHast(node);
					const existing = Array.isArray(cloned.properties.className)
						? cloned.properties.className
						: [];
					cloned.properties.className = [...existing, 'wiki-cite'];
					const clonedLink = cloned.children.find(
						/** @param {any} c */
						(c) =>
							c.type === 'element' &&
							c.tagName === 'a' &&
							c.properties?.dataFootnoteRef !== undefined
					);
					if (clonedLink) {
						if (numText && !numText.startsWith('[')) {
							clonedLink.children = [{ type: 'text', value: `[${numText}]` }];
						}
						const refClass = Array.isArray(clonedLink.properties.className)
							? clonedLink.properties.className
							: [];
						clonedLink.properties.className = [...refClass, 'wiki-cite-link'];
					}
					return cloned;
				},
			},
			{
				filter: ['section'],
				/** @param {any} node */
				visit(node) {
					if (node.properties?.dataFootnotes === undefined) return;
					const cloned = cloneHast(node);
					cloned.properties.className = ['wiki-references-section'];
					for (const child of cloned.children) {
						if (child.type === 'element' && child.tagName === 'h2') {
							child.properties.className = ['wiki-references__heading'];
							child.children = [{ type: 'text', value: 'References' }];
						}
						if (child.type === 'element' && child.tagName === 'ol') {
							child.properties.className = ['wiki-references'];
							for (const li of child.children) {
								if (li.type !== 'element' || li.tagName !== 'li') continue;
								/** @type {any[]} */
								const backrefs = [];
								/** @param {any[]} nodes */
								const stripBackrefs = (nodes) => {
									const kept = [];
									for (const n of nodes || []) {
										if (
											n.type === 'element' &&
											n.tagName === 'a' &&
											n.properties?.dataFootnoteBackref !== undefined
										) {
											n.children = [{ type: 'text', value: '^' }];
											const cls = Array.isArray(n.properties.className)
												? n.properties.className
												: [];
											n.properties.className = [
												...cls.filter(/** @param {any} c */ (c) => c !== 'data-footnote-backref'),
												'wiki-ref-back',
											];
											backrefs.push(n);
										} else {
											if (n.children) n.children = stripBackrefs(n.children);
											kept.push(n);
										}
									}
									return kept;
								};
								li.children = stripBackrefs(li.children);
								if (backrefs.length > 0) {
									const prefixNodes = [];
									backrefs.forEach((b, idx) => {
										if (idx > 0) prefixNodes.push({ type: 'text', value: ' ' });
										prefixNodes.push(b);
									});
									prefixNodes.push({ type: 'text', value: ' ' });
									const firstP = li.children.find(
										/** @param {any} c */
										(c) => c.type === 'element' && c.tagName === 'p'
									);
									if (firstP) {
										firstP.children = [...prefixNodes, ...(firstP.children || [])];
									} else {
										li.children = [...prefixNodes, ...(li.children || [])];
									}
								}
							}
						}
					}
					return cloned;
				},
			},
		],
	};
}

/**
 * Sätteri HAST plugin that automatically prefixes root-relative Markdown/MDX links
 * with the configured GitHub Pages base path when deploying to a project repo.
 */
function satteriPrefixBasePlugin() {
	return {
		name: 'cremalion-prefix-base',
		element: [
			{
				filter: ['a'],
				/** @param {any} node @param {any} ctx */
				visit(node, ctx) {
					const href = node.properties?.href;
					if (
						typeof href === 'string' &&
						href.startsWith('/') &&
						!href.startsWith('//') &&
						normalizedBase &&
						href !== normalizedBase &&
						!href.startsWith(`${normalizedBase}/`)
					) {
						ctx.setProperty(node, 'href', `${normalizedBase}${href}`);
					}
				},
			},
		],
	};
}

/**
 * Build-time integration that builds backlinks.json and cremalion-pool.json
 * directly from src/data/wiki.db and src/content/prose/ Markdown files.
 */
function cremalionSyncIntegration() {
	return {
		name: 'cremalion-wiki-sync',
		hooks: {
			'astro:config:setup': () => {
				generateWikiArtifacts(process.cwd());
			},
			'astro:build:start': () => {
				generateWikiArtifacts(process.cwd());
			},
		},
	};
}

export default defineConfig({
	site,
	base,
	markdown: {
		processor: satteri({
			hastPlugins: [satteriWikipediaFootnotesPlugin(), satteriPrefixBasePlugin()],
		}),
	},
	integrations: [
		cremalionSyncIntegration(),
		starlight({
			title: 'COFFEE COMPENDIUM',
			description:
				'A 16-bit specialty coffee encyclopedia and playable Cremalion roast-tier trivia arcade.',
			customCss: ['./src/styles/pixel-theme.css'],
			head: [
				{
					tag: 'link',
					attrs: {
						rel: 'preconnect',
						href: 'https://fonts.googleapis.com',
					},
				},
				{
					tag: 'link',
					attrs: {
						rel: 'preconnect',
						href: 'https://fonts.gstatic.com',
						crossorigin: true,
					},
				},
				{
					tag: 'link',
					attrs: {
						rel: 'stylesheet',
						href: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400..700;1,6..72,400..600&family=Pixelify+Sans:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap',
					},
				},
			],
			components: {
				Head: './src/components/starlight/Head.astro',
				ThemeProvider: './src/components/starlight/ThemeProvider.astro',
				ThemeSelect: './src/components/starlight/ThemeSelect.astro',
				SiteTitle: './src/components/starlight/SiteTitle.astro',
				Header: './src/components/starlight/Header.astro',
				PageTitle: './src/components/starlight/PageTitle.astro',
				Footer: './src/components/starlight/Footer.astro',
				PageFrame: './src/components/starlight/PageFrame.astro',
			},
			sidebar: [
				{ label: 'Encyclopedia Index', slug: 'index' },
				{
					label: 'Varietals',
					items: [
						{ label: 'Domain Index (Browse All)', link: '/varietals/' },
						{ autogenerate: { directory: 'varietals' } },
					],
				},
				{
					label: 'Processing',
					items: [
						{ label: 'Domain Index (Browse All)', link: '/processing/' },
						{ autogenerate: { directory: 'processing' } },
					],
				},
				{
					label: 'Brewing & Extraction',
					items: [
						{ label: 'Domain Index (Browse All)', link: '/brewing/' },
						{ autogenerate: { directory: 'brewing' } },
					],
				},
				{
					label: 'Water & Science',
					items: [
						{ label: 'Domain Index (Browse All)', link: '/science/' },
						{ autogenerate: { directory: 'science' } },
					],
				},
				{
					label: 'Origins & Terroir',
					items: [
						{ label: 'Domain Index (Browse All)', link: '/origins/' },
						{ autogenerate: { directory: 'origins' } },
					],
				},
				{
					label: 'Roasters',
					items: [
						{ label: 'Domain Index (Browse All)', link: '/roasters/' },
						{ autogenerate: { directory: 'roasters' } },
					],
				},
				{
					label: 'Tasting Notes',
					items: [
						{ label: 'Domain Index (Browse All)', link: '/notes/' },
						{ autogenerate: { directory: 'notes' } },
					],
				},
			],
		}),
		react(),
		sitemap(),
	],
});
