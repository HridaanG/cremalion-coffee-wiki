export type RoastTier =
	| 'Coal'
	| 'French / Vienna'
	| 'Full City'
	| 'City'
	| 'Nordic'
	| 'Ultralight';

export type RoastPoints = 10 | 15 | 30 | 60 | 85 | 100;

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
	shortLabel: string;
	points: RoastPoints;
	agtron: string;
	emoji: string;
	color: string;
	bg: string;
	textColor: string;
	tagline: string;
	isTrap?: boolean;
}

export const ROAST_TIERS: Record<RoastTier, RoastTierMeta> = {
	Coal: {
		tier: 'Coal',
		shortLabel: 'COAL',
		points: 10,
		agtron: 'Agtron < 30',
		emoji: '⬛',
		color: '#2c1a12',
		bg: '#3b2c25',
		textColor: '#fffaf0',
		tagline: 'Surface-level diner default. Everybody guesses this first.',
	},
	'French / Vienna': {
		tier: 'French / Vienna',
		shortLabel: 'FRENCH / VIENNA',
		points: 15,
		agtron: 'Agtron 32–40',
		emoji: '🟫',
		color: '#6b3e26',
		bg: '#7d4b2d',
		textColor: '#fffaf0',
		tagline: 'The "Too Clever" trap — predictable cafe-nerd flex.',
		isTrap: true,
	},
	'Full City': {
		tier: 'Full City',
		shortLabel: 'FULL CITY',
		points: 30,
		agtron: 'Agtron 45–55',
		emoji: '🟧',
		color: '#d96b27',
		bg: '#d96b27',
		textColor: '#fffaf0',
		tagline: 'Solid third-wave enthusiast dial-in.',
	},
	City: {
		tier: 'City',
		shortLabel: 'CITY',
		points: 60,
		agtron: 'Agtron 58–68',
		emoji: '🟨',
		color: '#c98a18',
		bg: '#e6a82e',
		textColor: '#2c1a12',
		tagline: 'True specialty coffee fluency.',
	},
	Nordic: {
		tier: 'Nordic',
		shortLabel: 'NORDIC',
		points: 85,
		agtron: 'Agtron 72–82',
		emoji: '🟩',
		color: '#2a9d8f',
		bg: '#2a9d8f',
		textColor: '#fffaf0',
		tagline: 'Deep-cut roaster & sensory lab territory.',
	},
	Ultralight: {
		tier: 'Ultralight',
		shortLabel: 'ULTRALIGHT',
		points: 100,
		agtron: 'Agtron 85+',
		emoji: '⬜',
		color: '#1b7a70',
		bg: '#d5f2ed',
		textColor: '#123d38',
		tagline: 'Rarest compendium gem. Pure terroir & experimental craft.',
	},
};

export const ROAST_TIER_ORDER: RoastTier[] = [
	'Coal',
	'French / Vienna',
	'Full City',
	'City',
	'Nordic',
	'Ultralight',
];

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
			title: 'FULL CITY REGULAR',
			tier: 'Full City',
			note: 'Comfortable cafe vocabulary — watch out for those French/Vienna crowd traps.',
		};
	}
	if (score >= 70) {
		return {
			title: 'FRENCH PRESS FLEXER',
			tier: 'French / Vienna',
			note: 'Caught in the "Too Clever" trap! Dig into the wiki to unlock Nordic & Ultralight points.',
		};
	}
	return {
		title: 'CHARCOAL DRIPPER',
		tier: 'Coal',
		note: 'Second crack smoke! Browse the compendium entries to level up your roast profile.',
	};
}
