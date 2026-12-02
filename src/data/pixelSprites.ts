import type { RoastTier, WikiCategory } from '../lib/coffeeMeta';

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

export const BEAN_GRID: string[] = [
	'................',
	'................',
	'.....KKKKKK.....',
	'...KKHHHHHHKK...',
	'..KHHMMMMMMSSK..',
	'..KHMMMKMMMMMK..',
	'.KHMMMMKMMMMMSK.',
	'.KHMMMMMKMMMMSK.',
	'.KHMMMMMKMMMMSK.',
	'.KHMMMMKMMMMMSK.',
	'.KHMMMMKMMMMSSK.',
	'..KMMMMKMMMSSK..',
	'..KMMSSKMMSSSK..',
	'...KKSSSSSSKK...',
	'.....KKKKKK.....',
	'................',
];

export const BEAN_PALETTES: Record<RoastTier, Record<string, string>> = {
	Coal: {
		K: '#1a0f0a',
		H: '#4f433d',
		M: '#2c1a12',
		S: '#140b07',
	},
	'French / Vienna': {
		K: '#2c1a12',
		H: '#b88360',
		M: '#5c311b',
		S: '#3d1e0f',
	},
	'Full City': {
		K: '#2c1a12',
		H: '#e6985e',
		M: '#9c4c1c',
		S: '#6b3110',
	},
	City: {
		K: '#2c1a12',
		H: '#f5be6b',
		M: '#c97a2b',
		S: '#915014',
	},
	Nordic: {
		K: '#2c1a12',
		H: '#96ece2',
		M: '#d69f56',
		S: '#a67130',
	},
	Ultralight: {
		K: '#1b4742',
		H: '#fffaf0',
		M: '#e8c488',
		S: '#2a9d8f',
	},
};

export const BEAN_PARTICLES: Record<RoastTier, PixelRect[]> = {
	Coal: [
		{ x: 4, y: 0, fill: '#7d736d' },
		{ x: 11, y: 1, fill: '#9e928b' },
		{ x: 1, y: 3, fill: '#6b6059' },
	],
	'French / Vienna': [
		{ x: 4, y: 4, fill: '#fffaf0' },
		{ x: 5, y: 4, fill: '#fffaf0' },
		{ x: 12, y: 2, fill: '#d96b27' },
	],
	'Full City': [
		{ x: 2, y: 1, fill: '#d96b27' },
		{ x: 13, y: 2, fill: '#e6a82e' },
	],
	City: [
		{ x: 1, y: 2, fill: '#e6a82e' },
		{ x: 14, y: 1, fill: '#fffaf0' },
	],
	Nordic: [
		{ x: 1, y: 1, fill: '#2a9d8f' },
		{ x: 14, y: 2, fill: '#2a9d8f' },
		{ x: 13, y: 13, fill: '#64c9bd' },
	],
	Ultralight: [
		{ x: 1, y: 1, fill: '#2a9d8f' },
		{ x: 14, y: 1, fill: '#2a9d8f' },
		{ x: 1, y: 14, fill: '#ffd166' },
		{ x: 14, y: 14, fill: '#2a9d8f' },
		{ x: 7, y: 0, fill: '#2a9d8f' },
		{ x: 8, y: 15, fill: '#ffd166' },
	],
};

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
