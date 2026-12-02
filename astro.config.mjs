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
			title: 'CREMALION',
			description:
				'A 16-bit specialty coffee field compendium and playable roast-tier word game.',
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
						href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Silkscreen:wght@400;700&family=VT323&display=swap',
					},
				},
			],
			components: {
				Head: './src/components/starlight/Head.astro',
				ThemeProvider: './src/components/starlight/ThemeProvider.astro',
				ThemeSelect: './src/components/starlight/ThemeSelect.astro',
				SiteTitle: './src/components/starlight/SiteTitle.astro',
				Header: './src/components/starlight/Header.astro',
				Hero: './src/components/starlight/Hero.astro',
				PageTitle: './src/components/starlight/PageTitle.astro',
				Footer: './src/components/starlight/Footer.astro',
				PageFrame: './src/components/starlight/PageFrame.astro',
			},
			sidebar: [
				{
					label: 'Arcade',
					items: [
						{
							label: 'Play Cremalion',
							link: '/play/',
							badge: { text: '16-BIT', variant: 'tip' },
						},
						{ label: 'Compendium Home', slug: 'index' },
					],
				},
				{
					label: 'Varietals',
					items: [
						{ slug: 'varietals/arabica', badge: { text: '10', variant: 'note' } },
						{ slug: 'varietals/geisha', badge: { text: '15', variant: 'caution' } },
						{ slug: 'varietals/bourbon', badge: { text: '30', variant: 'default' } },
						{ slug: 'varietals/sl28', badge: { text: '60', variant: 'success' } },
						{ slug: 'varietals/wush-wush', badge: { text: '85', variant: 'tip' } },
						{ slug: 'varietals/eugenioides', badge: { text: '100', variant: 'tip' } },
					],
				},
				{
					label: 'Processing',
					items: [
						{ slug: 'processing/washed', badge: { text: '10', variant: 'note' } },
						{ slug: 'processing/honey-process', badge: { text: '30', variant: 'default' } },
						{
							slug: 'processing/anaerobic-fermentation',
							badge: { text: '60', variant: 'success' },
						},
						{ slug: 'processing/thermal-shock', badge: { text: '85', variant: 'tip' } },
						{ slug: 'processing/koji-fermentation', badge: { text: '100', variant: 'tip' } },
					],
				},
				{
					label: 'Brewing & Science',
					items: [
						{ slug: 'brewing/french-press', badge: { text: '10', variant: 'note' } },
						{ slug: 'brewing/chemex', badge: { text: '15', variant: 'caution' } },
						{ slug: 'brewing/v60', badge: { text: '30', variant: 'default' } },
						{ slug: 'science/water-alkalinity', badge: { text: '60', variant: 'success' } },
						{ slug: 'brewing/tricolate', badge: { text: '85', variant: 'tip' } },
					],
				},
				{
					label: 'Roasters',
					items: [
						{
							slug: 'roasters/sample-featured-roaster',
							badge: { text: 'CRT', variant: 'tip' },
						},
					],
				},
			],
		}),
		react(),
	],
});
