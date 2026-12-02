import type { RoastTier } from '../../lib/coffeeMeta';

/**
 * 24x24 Pixel Coffee Bean Sprite for Cremalion's Roast & Scan sequence.
 * Shifts cleanly across all 6 roast tiers from Coal to Ultralight.
 */

const BEAN_24_GRID: string[] = [
	'........................',
	'........................',
	'........KKKKKKKK........',
	'......KKHHHHHHHHKK......',
	'.....KHHMMMMMMMMSSK.....',
	'....KHMMMMMMMKMMMMMK....',
	'...KHMMMMMMMKMMMMMMMK...',
	'...KHMMMMMMKMMMMMMMSK...',
	'..KHMMMMMMKMMMMMMMSSSK..',
	'..KHMMMMMMKMMMMMMMSSSK..',
	'..KHMMMMMMMKMMMMMMSSSK..',
	'..KHMMMMMMMKMMMMMMSSSK..',
	'..KHMMMMMMMMKMMMMMSSSK..',
	'..KHMMMMMMMMMKMMMMSSSK..',
	'..KHHMMMMMMMMKMMMMSSSK..',
	'...KHHMMMMMMKMMMMMSSK...',
	'...KHHMMMMMMKMMMMSSSK...',
	'....KHMMMMMKMMMMSSSK....',
	'.....KMMMMMKMMMSSSK.....',
	'......KKSSSSSSSKKK......',
	'........KKKKKKKK........',
	'........................',
	'........................',
	'........................',
];

const TIER_24_PALETTES: Record<RoastTier, Record<string, string>> = {
	Coal: {
		K: '#120a07',
		H: '#3a302b',
		M: '#1b120e',
		S: '#0e0806',
	},
	'French / Vienna': {
		K: '#24120a',
		H: '#fffaf0', // glossy surface oils
		M: '#592916',
		S: '#3d190b',
	},
	'Full City': {
		K: '#2c1a12',
		H: '#d98c50',
		M: '#8f4b20',
		S: '#663111',
	},
	City: {
		K: '#2c1a12',
		H: '#f0b36a',
		M: '#b56e2b',
		S: '#854c16',
	},
	Nordic: {
		K: '#2c1a12',
		H: '#f7dfb0',
		M: '#cfa15e',
		S: '#a67a3b',
	},
	Ultralight: {
		K: '#4a2912',
		H: '#fff3d1',
		M: '#e3ad62',
		S: '#c9873b',
	},
};

const TIER_24_SPARKLES: Record<RoastTier, { x: number; y: number; fill: string }[]> = {
	Coal: [
		{ x: 6, y: 1, fill: '#7d736d' },
		{ x: 16, y: 0, fill: '#9e928b' },
		{ x: 3, y: 4, fill: '#5c534e' },
		{ x: 19, y: 3, fill: '#6e645e' },
	],
	'French / Vienna': [
		{ x: 6, y: 6, fill: '#fffaf0' },
		{ x: 7, y: 6, fill: '#fffaf0' },
		{ x: 18, y: 3, fill: '#d96b27' },
	],
	'Full City': [
		{ x: 3, y: 3, fill: '#d96b27' },
		{ x: 20, y: 4, fill: '#e6a82e' },
	],
	City: [
		{ x: 2, y: 3, fill: '#e6a82e' },
		{ x: 21, y: 3, fill: '#fffaf0' },
	],
	Nordic: [
		{ x: 2, y: 2, fill: '#2a9d8f' },
		{ x: 21, y: 2, fill: '#2a9d8f' },
		{ x: 2, y: 19, fill: '#64c9bd' },
		{ x: 21, y: 19, fill: '#2a9d8f' },
		{ x: 11, y: 0, fill: '#96ece2' },
	],
	Ultralight: [
		{ x: 2, y: 2, fill: '#ffd166' },
		{ x: 21, y: 2, fill: '#2a9d8f' },
		{ x: 1, y: 11, fill: '#fffaf0' },
		{ x: 22, y: 11, fill: '#ffd166' },
		{ x: 2, y: 20, fill: '#2a9d8f' },
		{ x: 21, y: 20, fill: '#ffd166' },
		{ x: 11, y: 0, fill: '#ffd166' },
		{ x: 12, y: 22, fill: '#2a9d8f' },
	],
};

interface Props {
	tier: RoastTier;
	size?: number;
	roasting?: boolean;
	burst?: boolean;
}

export function PixelBean24({ tier, size = 96, roasting = false, burst = false }: Props) {
	const palette = TIER_24_PALETTES[tier] || TIER_24_PALETTES['Full City'];
	const sparkles = TIER_24_SPARKLES[tier] || [];
	const rects: { x: number; y: number; fill: string }[] = [];

	for (let y = 0; y < BEAN_24_GRID.length; y++) {
		const row = BEAN_24_GRID[y];
		for (let x = 0; x < row.length; x++) {
			const ch = row[x];
			if (ch !== '.' && palette[ch]) {
				rects.push({ x, y, fill: palette[ch] });
			}
		}
	}

	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			width={size}
			height={size}
			shapeRendering="crispEdges"
			className={`pixel-svg pixel-bean-24 ${roasting ? 'pixel-bean-24--roasting' : ''} ${
				burst ? 'pixel-bean-24--burst' : ''
			}`.trim()}
			role="img"
			aria-label={`${tier} 24x24 pixel roasted bean`}
		>
			{rects.map((r, i) => (
				<rect key={`r-${i}`} x={r.x} y={r.y} width={1} height={1} fill={r.fill} />
			))}
			<g className="pixel-bean__particles">
				{sparkles.map((s, i) => (
					<rect key={`s-${i}`} x={s.x} y={s.y} width={1} height={1} fill={s.fill} />
				))}
			</g>
		</svg>
	);
}
