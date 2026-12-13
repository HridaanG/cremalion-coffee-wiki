export type RoastTier =
	| 'Green Bean'
	| 'Coal'
	| 'French'
	| 'Medium-Dark'
	| 'City'
	| 'Nordic'
	| 'Ultralight';

export type RoastTierSlug =
	| 'green'
	| 'coal'
	| 'french'
	| 'medium-dark'
	| 'city'
	| 'nordic'
	| 'ultralight';

export type RoastPoints = 0 | 10 | 15 | 30 | 60 | 85 | 100;

export type WikiCategory =
	| 'varietals'
	| 'processing'
	| 'brewing'
	| 'science'
	| 'origins'
	| 'roasters'
	| 'notes';

export interface RoastTierMeta {
	tier: RoastTier;
	slug: RoastTierSlug;
	shortLabel: string;
	points: RoastPoints;
	agtron: string;
	agtronNumber: number;
	emoji: string;
	color: string;
	bg: string;
	textColor: string;
	tagline: string;
	isTrap?: boolean;
}

export const ROAST_TIERS: Record<RoastTier, RoastTierMeta> = {
	'Green Bean': {
		tier: 'Green Bean',
		slug: 'green',
		shortLabel: 'GREEN BEAN',
		points: 0,
		agtron: 'Unroasted',
		agtronNumber: 20,
		emoji: '🟢',
		color: '#5f734c',
		bg: '#7d9468',
		textColor: '#f6efe2',
		tagline: 'Unroasted raw seed. Miss or timeout on the cooling tray.',
	},
	Coal: {
		tier: 'Coal',
		slug: 'coal',
		shortLabel: 'COAL',
		points: 10,
		agtron: 'Agtron 25',
		agtronNumber: 25,
		emoji: '⬛',
		color: '#2c1a12',
		bg: '#3b2c25',
		textColor: '#fffaf0',
		tagline: 'Surface-level diner default. Everybody guesses this first.',
	},
	French: {
		tier: 'French',
		slug: 'french',
		shortLabel: 'FRENCH',
		points: 15,
		agtron: 'Agtron 35',
		agtronNumber: 35,
		emoji: '🟫',
		color: '#6b3e26',
		bg: '#7d4b2d',
		textColor: '#fffaf0',
		tagline: 'The "Too Clever" trap. Predictable cafe-nerd flex.',
		isTrap: true,
	},
	'Medium-Dark': {
		tier: 'Medium-Dark',
		slug: 'medium-dark',
		shortLabel: 'MEDIUM-DARK',
		points: 30,
		agtron: 'Agtron 48',
		agtronNumber: 48,
		emoji: '🟧',
		color: '#c2551a',
		bg: '#c2551a',
		textColor: '#fffaf0',
		tagline: 'Solid third-wave enthusiast dial-in.',
	},
	City: {
		tier: 'City',
		slug: 'city',
		shortLabel: 'CITY',
		points: 60,
		agtron: 'Agtron 62',
		agtronNumber: 62,
		emoji: '🟨',
		color: '#c98a18',
		bg: '#e6a82e',
		textColor: '#2c1a12',
		tagline: 'True specialty coffee fluency.',
	},
	Nordic: {
		tier: 'Nordic',
		slug: 'nordic',
		shortLabel: 'NORDIC',
		points: 85,
		agtron: 'Agtron 78',
		agtronNumber: 78,
		emoji: '🟩',
		color: '#2a9d8f',
		bg: '#2a9d8f',
		textColor: '#fffaf0',
		tagline: 'Deep-cut roaster and sensory lab territory.',
	},
	Ultralight: {
		tier: 'Ultralight',
		slug: 'ultralight',
		shortLabel: 'ULTRALIGHT',
		points: 100,
		agtron: 'Agtron 92',
		agtronNumber: 92,
		emoji: '⬜',
		color: '#1b7a70',
		bg: '#d5f2ed',
		textColor: '#123d38',
		tagline: 'One in a Cremalion. Pure terroir and archival craft.',
	},
};

export const ROAST_TIER_ORDER: RoastTier[] = [
	'Green Bean',
	'Coal',
	'French',
	'Medium-Dark',
	'City',
	'Nordic',
	'Ultralight',
];

export function normalizeRoastTier(raw?: string | null): RoastTier {
	const key = String(raw || '').trim().toLowerCase();
	if (key === 'green' || key === 'green bean' || key === 'unroasted') return 'Green Bean';
	if (key === 'coal') return 'Coal';
	if (key === 'french' || key === 'french / vienna' || key === 'french-vienna') return 'French';
	if (key === 'medium-dark' || key === 'medium dark' || key === 'full city' || key === 'full-city') {
		return 'Medium-Dark';
	}
	if (key === 'city') return 'City';
	if (key === 'nordic') return 'Nordic';
	if (key === 'ultralight') return 'Ultralight';
	return 'Medium-Dark';
}

export const CATEGORY_CODES: Record<WikiCategory, string> = {
	varietals: 'VAR',
	processing: 'PRO',
	brewing: 'BRW',
	science: 'SCI',
	origins: 'ORG',
	roasters: 'RST',
	notes: 'NOT',
};

export interface CategoryMeta {
	id: WikiCategory;
	label: string;
	shortLabel: string;
	description: string;
	bannerImage: string;
	sceneLabel: string;
}

export const CATEGORY_META: Record<WikiCategory, CategoryMeta> = {
	varietals: {
		id: 'varietals',
		label: 'Varietals & Species',
		shortLabel: 'VARIETALS',
		description: 'Botanical lineages, wild landraces, and rare Coffea species.',
		bannerImage: '/art/cat-varietals.png',
		sceneLabel: 'HIGHLAND COFFEE FARM',
	},
	processing: {
		id: 'processing',
		label: 'Post-Harvest Processing',
		shortLabel: 'PROCESSING',
		description: 'Fermentation protocols, mucilage retention, and drying curves.',
		bannerImage: '/art/cat-processing.png',
		sceneLabel: 'WET MILL & DRYING BEDS',
	},
	brewing: {
		id: 'brewing',
		label: 'Manual Brewing & Hardware',
		shortLabel: 'BREWING',
		description: 'Percolation geometry, filter resistance, and agitation recipes.',
		bannerImage: '/art/cat-brewing.png',
		sceneLabel: 'SPECIALTY BREW CAFE',
	},
	science: {
		id: 'science',
		label: 'Water & Extraction Science',
		shortLabel: 'SCIENCE',
		description: 'Buffer chemistry, GH/KH balance, and refractometry.',
		bannerImage: '/art/cat-science.png',
		sceneLabel: 'CUPPING & CHEMISTRY LAB',
	},
	origins: {
		id: 'origins',
		label: 'Coffee Origins & Terroir',
		shortLabel: 'ORIGINS',
		description: 'High-altitude producing regions, volcanic soils, and regional harvest traditions.',
		bannerImage: '/art/cat-origins.png',
		sceneLabel: 'VOLCANIC HIGHLANDS',
	},
	roasters: {
		id: 'roasters',
		label: 'Featured Roasters',
		shortLabel: 'ROASTERS',
		description: 'Independent micro-roasteries pushing high-agtron clarity.',
		bannerImage: '/art/cat-roasters.png',
		sceneLabel: 'MICRO-ROASTERY WORKSHOP',
	},
	notes: {
		id: 'notes',
		label: 'Tasting Notes & Sensory',
		shortLabel: 'NOTES',
		description: 'Sensory lexicon, volatile flavor compounds, and cupping reference descriptors.',
		bannerImage: '/art/cat-notes.png',
		sceneLabel: 'BOTANICAL TASTING TABLE',
	},
};

export interface CremalionPromptDef {
	id: string;
	question: string;
	hint: string;
}

export const WEEKLY_PROMPTS: CremalionPromptDef[] = [
	{
		id: 'varietal',
		question: 'Name a specialty coffee varietal or species',
		hint: 'Think beyond the supermarket bag — heirloom, hybrid, or wild Coffea lineage.',
	},
	{
		id: 'processing',
		question: 'Name a coffee processing or fermentation method',
		hint: 'How cherry fruit and mucilage are transformed before green milling.',
	},
	{
		id: 'brewing-science',
		question: 'Name a manual coffee brewer or extraction concept',
		hint: 'Immersion, flat-bottom, conical, zero-bypass, or water chemistry.',
	},
	{
		id: 'rare-cultivar-ferment',
		question: 'Name an ultra-rare coffee cultivar or experimental fermentation',
		hint: 'Careful of the obvious competition-lot trap — reach deeper into the lab.',
	},
	{
		id: 'classic-varietal-brewer',
		question: 'Name a classic coffee varietal or pour-over brewer',
		hint: 'Foundational cultivars and iconic benchtop drippers.',
	},
];

export function getRoastProfileTitle(score: number): {
	title: string;
	tier: RoastTier;
	note: string;
} {
	if (score >= 440) {
		return {
			title: 'ULTRALIGHT ARCHIVIST',
			tier: 'Ultralight',
			note: '85+ Agtron precision. You bypassed every hype trap and pulled pure compendium gems.',
		};
	}
	if (score >= 340) {
		return {
			title: 'NORDIC CUPPER',
			tier: 'Nordic',
			note: 'High-clarity sensory calibration. Crisp acidity, zero scorched guesses.',
		};
	}
	if (score >= 220) {
		return {
			title: 'CITY CALIBRATOR',
			tier: 'City',
			note: 'Balanced third-wave knowledge with room to uncover deeper rare cultivars.',
		};
	}
	if (score >= 120) {
		return {
			title: 'MEDIUM-DARK REGULAR',
			tier: 'Medium-Dark',
			note: 'Comfortable cafe vocabulary. Watch out for those French crowd traps.',
		};
	}
	if (score >= 70) {
		return {
			title: 'FRENCH PRESS FLEXER',
			tier: 'French',
			note: 'Caught in the "Too Clever" trap! Dig into the archive to unlock Nordic and Ultralight points.',
		};
	}
	if (score > 0) {
		return {
			title: 'CHARCOAL DRIPPER',
			tier: 'Coal',
			note: 'Second crack smoke! Browse compendium entries to level up your roast profile.',
		};
	}
	return {
		title: 'UNROASTED SEED',
		tier: 'Green Bean',
		note: 'Zero development in the drum. Try another flight to calibrate your palate.',
	};
}
