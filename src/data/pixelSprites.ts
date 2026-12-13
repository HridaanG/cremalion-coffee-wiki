import { normalizeRoastTier, type RoastTier, type WikiCategory } from '../lib/coffeeMeta';

export interface PixelRect {
	x: number;
	y: number;
	fill: string;
}

export interface SpriteDefinition {
	grid: string[];
	palette: Record<string, string>;
}

export const CATEGORY_SPRITES: Record<WikiCategory, SpriteDefinition> = {
	varietals: {
		grid: [
			'........KKK.....',
			'.......KLLLK....',
			'......KLllLLK...',
			'......KLLLLK....',
			'....KK.KKKK.....',
			'...KBBK..K......',
			'..KBbbBK.K.KKK..',
			'..KBBBBK.KRRRKK.',
			'...KKKK.KRRhRRK.',
			'....KK..KRRRRRK.',
			'...KKK..KRRRRK..',
			'..KRRRK..KKKK...',
			'.KRRhRRK........',
			'.KRRRRRK........',
			'..KRRRK.........',
			'...KKK..........',
		],
		palette: {
			K: '#2c1a12',
			L: '#2a9d8f',
			l: '#64c9bd',
			B: '#6b3e26',
			b: '#9c623e',
			R: '#d94827',
			h: '#ffd1a3',
		},
	},
	processing: {
		grid: [
			'......KKKK......',
			'......KTTK......',
			'.......KK.......',
			'....KKKKKKKK....',
			'...KSSSSSSSSK...',
			'..KSsSSSSSSSsK..',
			'..KSSSSSSSSSSK..',
			'..KSSKKKKKKSSK..',
			'..KSSKTTTTKSSK..',
			'..KSSKTttTKSSK..',
			'..KSSKTTTTKSSK..',
			'..KSSKKKKKKSSK..',
			'..KSSSSSSSSSSK..',
			'...KKKKKKKKKK...',
			'....KK....KK....',
			'...KKKK..KKKK...',
		],
		palette: {
			K: '#2c1a12',
			S: '#eae0cc',
			s: '#fffaf0',
			T: '#2a9d8f',
			t: '#7be0d3',
		},
	},
	brewing: {
		grid: [
			'.....K....K.....',
			'......K....K....',
			'..KKKKKKKKKKKK..',
			'..KCCCCCCCCCCK..',
			'...KCCcCCcCCK...',
			'....KCCCCCCK....',
			'.....KCCCCK.....',
			'....KKKKKKKK....',
			'...KGGGGGGGGK...',
			'..KGGDDDDDDGGK..',
			'..KGDDDDDDDDGK..',
			'..KGDDDDDDDDGK..',
			'..KGDDDDDDDDGK..',
			'...KGGGGGGGGK...',
			'....KKKKKKKK....',
			'................',
		],
		palette: {
			K: '#2c1a12',
			C: '#d96b27',
			c: '#f5a871',
			G: '#fffaf0',
			D: '#4a2a1b',
		},
	},
	science: {
		grid: [
			'......KKKK......',
			'......KGGK......',
			'......KGGK......',
			'......KGGK......',
			'.....KGGGGK.....',
			'....KGGGGGGK....',
			'...KGGGGGGGGK...',
			'..KGGTTTTTTGGK..',
			'..KGTTtTTTtTGK..',
			'.KGGTTTTTTTTGGK.',
			'.KGTTTTtTTTTTGK.',
			'.KGGTTTTTTTTGGK.',
			'..KGGGGGGGGGGK..',
			'...KKKKKKKKKK...',
			'................',
			'................',
		],
		palette: {
			K: '#2c1a12',
			G: '#fffaf0',
			T: '#2a9d8f',
			t: '#96ece2',
		},
	},
	origins: {
		grid: [
			'................',
			'.......KK.......',
			'......KSSK......',
			'.....KSSSSK.....',
			'....KSSMMSSK....',
			'...KMMMMMMMSK...',
			'..KMMGGGGMMMSK..',
			'.KMMGGGGGGMMMSK.',
			'.KMGGGGGGGGMMSK.',
			'KKGGGGGGGGGGGMKK',
			'KGGGGGGGGGGGGGGK',
			'KGGGGGTTTTGGGGGK',
			'KGGGGTTTTTTGGGGK',
			'KGGGTTTTTTTTGGGK',
			'KKKKKKKKKKKKKKKK',
			'................',
		],
		palette: {
			K: '#2c1a12',
			S: '#fffaf0',
			M: '#8c6d53',
			G: '#2a9d8f',
			T: '#1f7a6e',
		},
	},
	roasters: {
		grid: [
			'...KKKK.........',
			'..KCCCCK........',
			'...KCCK.........',
			'....KK..KKKKKK..',
			'...KKKKKKKKKKKK.',
			'..KDDDDDDDDDDDK.',
			'..KDdDDDDDDDDDK.',
			'..KDDDDDDDDDDDK.',
			'..KKKKKKKKKKKKK.',
			'..KOOOKKKKOOOO..',
			'..KOOK.KK.KOO...',
			'..KFFK.FF.KFFK..',
			'..KffK.ff.KffK..',
			'.KKKKKKKKKKKKKK.',
			'.KSSSSSSSSSSSSK.',
			'.KKKKKKKKKKKKKK.',
		],
		palette: {
			K: '#2c1a12',
			C: '#d96b27',
			D: '#6b3e26',
			d: '#b8764a',
			O: '#eae0cc',
			F: '#d96b27',
			f: '#ffd166',
			S: '#c9bba3',
		},
	},
	notes: {
		grid: [
			'................',
			'....K......K....',
			'...KA......AK...',
			'....K..KK..K....',
			'......KTTK......',
			'..KKKKKKKKKKKK..',
			'.KCCCCCCCCCCCCK.',
			'.KCLLCCCCCCCCCK.',
			'.KCCCCCCCCCCCCK.',
			'..KCCCCCCCCCCK..',
			'...KSSSSSSSSK...',
			'....KKKKKKKK....',
			'..KK........KK..',
			'.KSSKKKKKKKKSSK.',
			'..KKKKKKKKKKKK..',
			'................',
		],
		palette: {
			K: '#2c1a12',
			A: '#e6a82e',
			T: '#2a9d8f',
			C: '#fffaf0',
			L: '#f4ebd9',
			S: '#c9bba3',
		},
	},
};

export const BEAN_SPRITES: Record<RoastTier, SpriteDefinition> = {
	'Green Bean': {
		// Pale sage unroasted raw seed with silver-skin crease and idle pixel dots
		grid: [
			'....d...........',
			'................',
			'......KKKKK.....',
			'....KKLLLLLKK...',
			'...KLLMMMMWMMK..',
			'..KLLMMMWWMMMSK.',
			'..KLMMMWMMMMSSK.',
			'..KMMMWWMMMMSSK.',
			'..KMMMWMMMMSSSK.',
			'...KMMWMMMSSSK..',
			'...KKSSSSSSKK...',
			'.....KKKKKK.....',
			'.............D..',
			'..D.............',
			'................',
			'................',
		],
		palette: {
			K: '#2a3620',
			L: '#c7d6b1',
			M: '#99ae7e',
			S: '#72875b',
			W: '#eef3e3',
			D: '#7d9468',
			d: '#c7d6b1',
		},
	},
	Coal: {
		// Jagged charred charcoal briquette with red ember cracks and rising dark smoke pixels
		grid: [
			'...Q......P.....',
			'....P......Q....',
			'..P....KKK......',
			'.....KKCAAKK....',
			'...KKCACCCAEK...',
			'..KAAACCCEFECK..',
			'..KCCCEEFCCCK...',
			'.KCCCEFCCAECCK..',
			'.KCAAKCEECCCK...',
			'..KCCCKEFFCCK...',
			'..KCCCEECCACK...',
			'...KCCAECCCK....',
			'...KKCCCCKK.....',
			'.....KKKK.......',
			'................',
			'................',
		],
		palette: {
			K: '#120c0a',
			C: '#29211d',
			A: '#453a35',
			E: '#df4523',
			F: '#ff8c38',
			P: '#5c524d',
			Q: '#7d726c',
		},
	},
	French: {
		// Glossy dark mahogany bean dripping specular oil droplets plus a cheeky pixel monocle
		grid: [
			'................',
			'....KKKKKK......',
			'..KKBHHHHBKK....',
			'.KBHBBBBBBBBK...',
			'.KBBBBGGGGGGK...',
			'.KBBBGLLLLLLGK..',
			'.KBBBGLLHHLLGK..',
			'.KBBBGGGGGGGGK..',
			'.KBBBBKBBBBGOK..',
			'.KDDDDKBBBBO.G..',
			'..KDDDKDDDO..G..',
			'...KKKDDDDK.....',
			'....OKKKKK......',
			'....O....O......',
			'.........D......',
			'................',
		],
		palette: {
			K: '#1a0b05',
			B: '#522510',
			D: '#301307',
			H: '#fff3de',
			O: '#823f1b',
			G: '#e2be76',
			L: '#9fe8df',
		},
	},
	'Medium-Dark': {
		// Rich roasted espresso-brown bean with clean center seam and soft warm steam curl
		grid: [
			'.......w........',
			'......W.........',
			'.......W........',
			'.....KKKKKK.....',
			'...KKHHHHMMKK...',
			'..KHHMMMMKMMMK..',
			'.KHMMMMMMKMMMSK.',
			'.KHMMMMMKMMMMMK.',
			'.KMMMMMMKMMMMSK.',
			'.KMMMMMKMMMMSSK.',
			'.KMMMMMKMMMSSSK.',
			'..KMMMMKMMSSSK..',
			'...KKSSKSSSKK...',
			'.....KKKKKK.....',
			'................',
			'................',
		],
		palette: {
			K: '#241108',
			H: '#b86832',
			M: '#7d3c18',
			S: '#52240c',
			W: '#f6efe2',
			w: '#cbb89d',
		},
	},
	City: {
		// Warm caramel-amber bean paired with a tiny brass cupping-spoon glint
		grid: [
			'................',
			'............WW..',
			'....KKKKK..YBB..',
			'..KKHHHHMKKBB...',
			'.KHHMMMMMKBB....',
			'.KHMMMMMKBBK....',
			'.KMMMMMKMBK.....',
			'.KMMMMKMMK......',
			'.KMMMMKMMMK.....',
			'.KMMMSKKWYYK....',
			'..KMSSKYYYYK....',
			'..KSSSKBYYBK....',
			'...KKKKKBBK.....',
			'........KK......',
			'................',
			'................',
		],
		palette: {
			K: '#2c1a12',
			H: '#f5bd64',
			M: '#c97a2b',
			S: '#8f4e12',
			B: '#b88628',
			Y: '#edd07e',
			W: '#fffaf0',
		},
	},
	Nordic: {
		// Pale Scandinavian-tan bean framed by delicate floral/frost 4-pixel diamond motes
		grid: [
			'..T..........T..',
			'.T.T........T.T.',
			'..T...KKKK...T..',
			'....KKHHHHKK....',
			'...KHHMMMMMMK...',
			'..KHMMMMKMMMMK..',
			'..KHMMMKMMMMMK..',
			'..KMMMMKMMMMSK..',
			'..KMMMMKMMMSSK..',
			'...KMMMKMMSSK...',
			'...KKSSKSSKK....',
			'.....KKKKKK.....',
			'.F............F.',
			'F.F..........F.F',
			'.F............F.',
			'................',
		],
		palette: {
			K: '#3d2817',
			H: '#f7e5c1',
			M: '#d6a664',
			S: '#a87a3d',
			T: '#2a9d8f',
			F: '#9ef0e6',
		},
	},
	Ultralight: {
		// Luminous cinnamon-gold bean wearing a pixel golden crema crown with radiating rays
		grid: [
			'..R....W....R...',
			'...R..C.C..R....',
			'....KCWCWCK.....',
			'....KCCCCCK.....',
			'....KKKKKKK.....',
			'..KKHHHHHHMKK...',
			'.KHHMMMMKMMMMK..',
			'RKMMMMMKMMMMMSR.',
			'.KMMMMMKMMMMSSK.',
			'.KMMMMKMMMMSSSK.',
			'..KMMMKMMMSSSK..',
			'...KKSSKSSSKK...',
			'....KKKKKKKK....',
			'..R..........R..',
			'.R............R.',
			'................',
		],
		palette: {
			K: '#4a2f10',
			H: '#fff7d9',
			M: '#ebb959',
			S: '#c48528',
			C: '#ffd166',
			W: '#fffaf0',
			R: '#e2be76',
		},
	},
};

export const BEAN_PARTICLES: Record<RoastTier, PixelRect[]> = {
	'Green Bean': [
		{ x: 1, y: 5, fill: '#99ae7e' },
		{ x: 14, y: 10, fill: '#c7d6b1' },
	],
	Coal: [
		{ x: 6, y: 0, fill: '#5c524d' },
		{ x: 12, y: 1, fill: '#7d726c' },
		{ x: 1, y: 4, fill: '#df4523' },
	],
	French: [
		{ x: 2, y: 1, fill: '#fff3de' },
		{ x: 13, y: 13, fill: '#823f1b' },
	],
	'Medium-Dark': [
		{ x: 8, y: 0, fill: '#f6efe2' },
		{ x: 13, y: 3, fill: '#d96b27' },
	],
	City: [
		{ x: 14, y: 0, fill: '#fffaf0' },
		{ x: 1, y: 12, fill: '#edd07e' },
	],
	Nordic: [
		{ x: 7, y: 1, fill: '#9ef0e6' },
		{ x: 14, y: 7, fill: '#2a9d8f' },
	],
	Ultralight: [
		{ x: 0, y: 7, fill: '#fffaf0' },
		{ x: 15, y: 7, fill: '#fffaf0' },
		{ x: 7, y: 14, fill: '#ffd166' },
	],
};

export function getBeanSprite(rawTier?: string | null): {
	tier: RoastTier;
	rects: PixelRect[];
	particles: PixelRect[];
} {
	const tier = normalizeRoastTier(rawTier);
	const def = BEAN_SPRITES[tier] || BEAN_SPRITES['Medium-Dark'];
	return {
		tier,
		rects: gridToRects(def.grid, def.palette),
		particles: BEAN_PARTICLES[tier] || [],
	};
}

export function gridToRects(grid: string[], palette: Record<string, string>): PixelRect[] {
	const rects: PixelRect[] = [];
	for (let y = 0; y < grid.length; y++) {
		const row = grid[y];
		for (let x = 0; x < row.length; x++) {
			const ch = row[x];
			if (ch !== '.' && palette[ch]) {
				rects.push({ x, y, fill: palette[ch] });
			}
		}
	}
	return rects;
}
