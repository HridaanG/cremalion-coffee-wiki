// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import react from '@astrojs/react';
import { satteri } from '@astrojs/markdown-satteri';
import { generateWikiArtifacts } from './src/lib/wikiGenerator.mjs';

const githubRepo = process.env.GITHUB_REPOSITORY;
let site = 'http://localhost:4321';
let base = '/';

if (githubRepo && githubRepo.includes('/')) {
	const [owner, repo] = githubRepo.split('/');
	site = `https://${owner}.github.io`;
	base = repo.endsWith('.github.io') ? '/' : `/${repo}`;
}

const normalizedBase = base === '/' ? '' : base.replace(/\/$/, '');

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
 * directly from src/content/docs/ frontmatter & Markdown links.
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
			hastPlugins: [satteriPrefixBasePlugin()],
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
						href: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Pixelify+Sans:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap',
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
						{ slug: 'varietals/arabica' },
						{ slug: 'varietals/bourbon' },
						{ slug: 'varietals/eugenioides' },
						{ slug: 'varietals/geisha' },
						{ slug: 'varietals/sl28' },
						{ slug: 'varietals/wush-wush' },
					],
				},
				{
					label: 'Processing',
					items: [
						{ slug: 'processing/anaerobic-fermentation' },
						{ slug: 'processing/honey-process' },
						{ slug: 'processing/koji-fermentation' },
						{ slug: 'processing/thermal-shock' },
						{ slug: 'processing/washed' },
					],
				},
				{
					label: 'Brewing & Extraction',
					items: [
						{ slug: 'brewing/chemex' },
						{ slug: 'brewing/french-press' },
						{ slug: 'brewing/tricolate' },
						{ slug: 'brewing/v60' },
					],
				},
				{
					label: 'Water & Science',
					items: [{ slug: 'science/water-alkalinity' }],
				},
				{
					label: 'Roasters',
					items: [{ slug: 'roasters/sample-featured-roaster' }],
				},
			],
		}),
		react(),
	],
});
