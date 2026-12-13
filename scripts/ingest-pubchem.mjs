import fs from 'node:fs';
import path from 'node:path';
import {
	exportDbSnapshot,
	getProseDir,
	openWikiDb,
	upsertWikiEntry,
} from '../src/lib/wikiDb.mjs';
import { generateWikiArtifacts } from '../src/lib/wikiGenerator.mjs';

const PUG_REST_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const PUG_VIEW_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug_view';
const MIN_REQUEST_INTERVAL_MS = 380; // <= 3 req/sec (PubChem limit is 5 req/sec)
const MAX_RETRIES = 5;

const BANNED_PROSE_MAP = new Map([
	['delve', 'examine'],
	['delves', 'examines'],
	['delved', 'examined'],
	['delving', 'examining'],
	['testament', 'record'],
	['testaments', 'records'],
	['symphony', 'combination'],
	['symphonies', 'combinations'],
	['tapestry', 'assemblage'],
	['tapestries', 'assemblages'],
	['elevate', 'raise'],
	['elevates', 'raises'],
	['elevated', 'raised'],
	['elevating', 'raising'],
	['renowned', 'widely known'],
	['exquisite', 'distinctive'],
	['exquisitely', 'distinctly'],
	['unlock', 'enable'],
	['unlocks', 'enables'],
	['unlocked', 'enabled'],
	['unlocking', 'enabling'],
	['landscape', 'sector'],
	['landscapes', 'sectors'],
	['beacon', 'reference'],
	['beacons', 'references'],
	['celebrated', 'established'],
	['legendary', 'historically prominent'],
	['prized', 'valued'],
	['vibrant', 'pronounced'],
]);

const BANNED_REGEX =
	/\b(delve|delves|delved|delving|testament|testaments|symphony|symphonies|tapestry|tapestries|elevate|elevates|elevated|elevating|renowned|exquisite|exquisitely|unlock|unlocks|unlocked|unlocking|landscape|landscapes|beacon|beacons|celebrated|legendary|prized|vibrant|not just\b|whether you are)\b/gi;

const COMPOUNDS = [
	{
		slug: 'caffeine',
		title: 'Caffeine',
		queryName: 'Caffeine',
		discipline: 'Alkaloid & Purine Chemistry',
		unit: 'g/mol · mg/L (ppm)',
		instrument: 'HPLC-UV / LC-MS',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Purine alkaloid contributing bitter taste perception and CNS stimulation',
		tier: 'Coal',
		points: 10,
		keystone: true,
		tags: ['alkaloid', 'pubchem-verified', 'extraction-physics'],
		links: [
			{ title: 'Arabica', href: '/varietals/arabica/', reason: 'occurs naturally in Coffea arabica seeds' },
			{ title: 'Eugenioides', href: '/varietals/eugenioides/', reason: 'wild diploid progenitor lineage of Coffea arabica' },
			{ title: 'Extraction Yield', href: '/science/extraction-yield/', reason: 'aqueous dissolution during percolation and immersion' },
		],
	},
	{
		slug: 'trigonelline',
		title: 'Trigonelline',
		queryName: 'Trigonelline',
		discipline: 'Alkaloid & Pyridine Chemistry',
		unit: 'g/mol · mg/L (ppm)',
		instrument: 'HPLC / LC-MS / NMR',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Pyridine alkaloid zwitterion and thermal aroma precursor',
		tier: 'Nordic',
		points: 85,
		keystone: true,
		tags: ['alkaloid', 'pubchem-verified', 'roast-chemistry'],
		links: [
			{ title: 'Arabica', href: '/varietals/arabica/', reason: 'plant metabolite studied in Coffea arabica' },
			{ title: 'Caffeine', href: '/science/caffeine/', reason: 'co-occurring coffee seed alkaloid fraction' },
		],
	},
	{
		slug: 'chlorogenic-acid',
		title: 'Chlorogenic Acid',
		queryName: 'Chlorogenic acid',
		discipline: 'Phenolic Ester Chemistry',
		unit: 'g/mol · mg/L (ppm)',
		instrument: 'HPLC-DAD / LC-MS',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Cinnamate ester of caffeic and quinic acids contributing phenolic bitterness and astringency',
		tier: 'City',
		points: 60,
		keystone: true,
		tags: ['phenolic-acids', 'pubchem-verified', 'roast-chemistry'],
		links: [
			{ title: 'Quinic Acid', href: '/science/quinic-acid/', reason: 'esterified moiety formed via condensation with caffeic acid' },
			{ title: 'Arabica', href: '/varietals/arabica/', reason: 'primary plant phenolic metabolite in green coffee' },
			{ title: 'Extraction Yield', href: '/science/extraction-yield/', reason: 'water-soluble phenolic fraction during brewing' },
		],
	},
	{
		slug: 'quinic-acid',
		title: 'Quinic Acid',
		queryName: 'Quinic acid',
		discipline: 'Cyclic Polyol Acid Chemistry',
		unit: 'g/mol · mg/L (ppm)',
		instrument: 'HPLC / Ion Chromatography',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Cyclohexanecarboxylic acid moiety released via chlorogenic acid cleavage',
		tier: 'City',
		points: 60,
		keystone: false,
		tags: ['organic-acids', 'pubchem-verified', 'roast-chemistry'],
		links: [
			{ title: 'Chlorogenic Acid', href: '/science/chlorogenic-acid/', reason: 'parent cinnamate ester conjugate' },
			{ title: 'Extraction Yield', href: '/science/extraction-yield/', reason: 'soluble organic acid fraction in brewed coffee' },
		],
	},
	{
		slug: 'citric-acid',
		title: 'Citric Acid',
		queryName: 'Citric acid',
		discipline: 'Organic Tricarboxylic Acid Chemistry',
		unit: 'g/mol · mg/L (ppm)',
		instrument: 'Ion Chromatography / HPLC / pH Meter',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Triprotic carboxylic acid driving bright citrus acidity and proton-buffer equilibrium',
		tier: 'French / Vienna',
		points: 15,
		keystone: true,
		tags: ['organic-acids', 'pubchem-verified', 'water-chemistry'],
		links: [
			{ title: 'Water Alkalinity', href: '/science/water-alkalinity/', reason: 'bicarbonate buffer neutralizes free hydrogen ions' },
			{ title: 'Bergamot', href: '/notes/bergamot/', reason: 'citrus sensory descriptor paired with organic acid clarity' },
			{ title: 'SL28', href: '/varietals/sl28/', reason: 'high-altitude washed cultivar noted for crisp acidity' },
		],
	},
	{
		slug: 'malic-acid',
		title: 'Malic Acid',
		queryName: 'Malic acid',
		discipline: 'Organic Dicarboxylic Acid Chemistry',
		unit: 'g/mol · mg/L (ppm)',
		instrument: 'Ion Chromatography / HPLC',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Dicarboxylic hydroxy acid associated with crisp orchard-fruit acidity',
		tier: 'Full City',
		points: 30,
		keystone: false,
		tags: ['organic-acids', 'pubchem-verified', 'water-chemistry'],
		links: [
			{ title: 'Citric Acid', href: '/science/citric-acid/', reason: 'co-extracted aliphatic organic acid fraction' },
			{ title: 'Water Alkalinity', href: '/science/water-alkalinity/', reason: 'alkalinity buffering governs perceived tartness' },
			{ title: 'Phosphoric Brightness', href: '/notes/phosphoric-brightness/', reason: 'contrasted with inorganic phosphate brightness in sensory lexicons' },
		],
	},
	{
		slug: 'phosphoric-acid',
		title: 'Phosphoric Acid',
		queryName: 'Phosphoric acid',
		discipline: 'Inorganic Oxoacid Chemistry',
		unit: 'g/mol · mg/L (ppm)',
		instrument: 'Ion Chromatography / ICP-OES / pH Meter',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Triprotic inorganic acid exhibiting low first dissociation pKa (pKa1 ~2.15)',
		tier: 'City',
		points: 60,
		keystone: false,
		tags: ['inorganic-acids', 'pubchem-verified', 'water-chemistry'],
		links: [
			{ title: 'Phosphoric Brightness', href: '/notes/phosphoric-brightness/', reason: 'sensory brightness benchmark anchored to H3PO4' },
			{ title: 'SL28', href: '/varietals/sl28/', reason: 'East African cultivar associated with phosphoric clarity' },
			{ title: 'Water Alkalinity', href: '/science/water-alkalinity/', reason: 'carbonate buffering modulates proton availability' },
		],
	},
	{
		slug: 'acetic-acid',
		title: 'Acetic Acid',
		queryName: 'Acetic acid',
		discipline: 'Volatile Carboxylic Acid Chemistry',
		unit: 'g/mol · mg/L (ppm)',
		instrument: 'GC-MS / HPLC / Titration',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Volatile monocarboxylic acid produced during fermentation and sugar degradation',
		tier: 'Full City',
		points: 30,
		keystone: false,
		tags: ['organic-acids', 'fermentation', 'pubchem-verified'],
		links: [
			{ title: 'Anaerobic Fermentation', href: '/processing/anaerobic-fermentation/', reason: 'microbial fermentation pathway influencing volatile acid balance' },
			{ title: 'Washed Process', href: '/processing/washed/', reason: 'tank fermentation control prevents excess vinegar pungency' },
			{ title: 'Water Alkalinity', href: '/science/water-alkalinity/', reason: 'aqueous buffering impacts sour perception' },
		],
	},
	{
		slug: 'lactic-acid',
		title: 'Lactic Acid',
		queryName: 'Lactic acid',
		discipline: 'Hydroxy Carboxylic Acid Chemistry',
		unit: 'g/mol · mg/L (ppm)',
		instrument: 'HPLC / Enzymatic Assay / Ion Chromatography',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Non-volatile alpha-hydroxy acid generated in controlled microbial mucilage fermentation',
		tier: 'Full City',
		points: 30,
		keystone: false,
		tags: ['organic-acids', 'fermentation', 'pubchem-verified'],
		links: [
			{ title: 'Anaerobic Fermentation', href: '/processing/anaerobic-fermentation/', reason: 'sealed tank fermentation favors lactic acid bacteria' },
			{ title: 'Washed Process', href: '/processing/washed/', reason: 'wet-mill fermentation environment' },
			{ title: 'Acetic Acid', href: '/science/acetic-acid/', reason: 'volatile fermentation co-metabolite' },
		],
	},
	{
		slug: 'linalool',
		title: 'Linalool',
		queryName: 'Linalool',
		discipline: 'Volatile Monoterpene Chemistry',
		unit: 'g/mol · µg/L (ppb)',
		instrument: 'HS-SPME-GC-MS / GC-O',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Volatile monoterpene alcohol imparting floral and bergamot-like citrus aroma',
		tier: 'City',
		points: 60,
		keystone: true,
		tags: ['terpenes', 'volatile-aroma', 'pubchem-verified'],
		links: [
			{ title: 'Bergamot', href: '/notes/bergamot/', reason: 'primary terpene alcohol driving bergamot citrus-floral character' },
			{ title: 'Geisha', href: '/varietals/geisha/', reason: 'floral-forward Arabica cultivar associated with monoterpene expression' },
			{ title: 'Geraniol', href: '/science/geraniol/', reason: 'isomeric monoterpene alcohol partner' },
		],
	},
	{
		slug: 'geraniol',
		title: 'Geraniol',
		queryName: 'Geraniol',
		discipline: 'Volatile Monoterpene Chemistry',
		unit: 'g/mol · µg/L (ppb)',
		instrument: 'HS-SPME-GC-MS / GC-O',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Acyclic monoterpenoid alcohol contributing sweet floral and rose-citrus top notes',
		tier: 'Nordic',
		points: 85,
		keystone: false,
		tags: ['terpenes', 'volatile-aroma', 'pubchem-verified'],
		links: [
			{ title: 'Linalool', href: '/science/linalool/', reason: 'structural monoterpene alcohol isomer' },
			{ title: 'Bergamot', href: '/notes/bergamot/', reason: 'citrus-floral aromatic complex' },
			{ title: 'Geisha', href: '/varietals/geisha/', reason: 'floral highland cultivar' },
		],
	},
	{
		slug: 'guaiacol',
		title: 'Guaiacol',
		queryName: 'Guaiacol',
		discipline: 'Volatile Methoxyphenol Chemistry',
		unit: 'g/mol · µg/L (ppb)',
		instrument: 'GC-MS / GC-O',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Aromatic methoxyphenol imparting smoky, woody, and spicy phenolic volatility',
		tier: 'Nordic',
		points: 85,
		keystone: false,
		tags: ['phenols', 'volatile-aroma', 'pubchem-verified', 'roast-chemistry'],
		links: [
			{ title: 'Espresso', href: '/brewing/espresso/', reason: 'concentrated extraction amplifies smoky phenolic aromatics' },
			{ title: 'Extraction Yield', href: '/science/extraction-yield/', reason: 'partitioning of moderately polar phenolics into brew water' },
		],
	},
	{
		slug: '2-furfurylthiol',
		title: '2-Furfurylthiol',
		queryName: '2-Furfurylthiol',
		discipline: 'Volatile Furan Thiol Chemistry',
		unit: 'g/mol · ng/L - µg/L',
		instrument: 'HS-SPME-GC-MS / GC-O',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Sulfur-containing furan thiol possessing potent roasted coffee aroma on dilution',
		tier: 'Ultralight',
		points: 100,
		keystone: false,
		tags: ['thiols', 'volatile-aroma', 'pubchem-verified', 'roast-chemistry'],
		links: [
			{ title: 'Espresso', href: '/brewing/espresso/', reason: 'pressurized extraction retains volatile roasted sulfur aromatics' },
			{ title: 'V60', href: '/brewing/v60/', reason: 'filter percolation balances delicate aroma release' },
			{ title: 'Extraction Yield', href: '/science/extraction-yield/', reason: 'mass transfer across ground coffee bed' },
		],
	},
	{
		slug: 'furaneol',
		title: 'Furaneol',
		queryName: 'Furaneol',
		discipline: 'Volatile Furanone Chemistry',
		unit: 'g/mol · µg/L (ppb)',
		instrument: 'GC-MS / GC-O',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Cyclic enol-ketone furanone responsible for sweet caramel-like and cooked-fruit aroma',
		tier: 'Ultralight',
		points: 100,
		keystone: false,
		tags: ['furanones', 'volatile-aroma', 'pubchem-verified', 'roast-chemistry'],
		links: [
			{ title: 'Honey Process', href: '/processing/honey-process/', reason: 'mucilage-retained sugars feed thermal browning precursors' },
			{ title: 'Natural Process', href: '/processing/natural-process/', reason: 'fruit-dried lots accentuate sweet caramel-berry perception' },
			{ title: 'Extraction Yield', href: '/science/extraction-yield/', reason: 'water-soluble sweet furanone dissolution' },
		],
	},
	{
		slug: 'diacetyl',
		title: 'Diacetyl',
		queryName: 'Diacetyl',
		discipline: 'Volatile Vicinal Diketone Chemistry',
		unit: 'g/mol · µg/L (ppb)',
		instrument: 'GC-MS / Headspace GC-ECD',
		brewRange: 'Not specified in PubChem (compound-specific)',
		role: 'Low-molecular vicinal diketone imparting buttery aroma notes',
		tier: 'Nordic',
		points: 85,
		keystone: false,
		tags: ['diketones', 'volatile-aroma', 'pubchem-verified', 'roast-chemistry'],
		links: [
			{ title: 'Anaerobic Fermentation', href: '/processing/anaerobic-fermentation/', reason: 'fermentation metabolism and roasting generate diketone precursors' },
			{ title: 'Espresso', href: '/brewing/espresso/', reason: 'high-concentration beverage emphasizes creamy aromatic perception' },
			{ title: 'Extraction Yield', href: '/science/extraction-yield/', reason: 'aqueous partitioning during brewing' },
		],
	},
];

function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanText(raw) {
	return String(raw || '')
		.replace(/\u00ad/g, '')
		.replace(/\u200b/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function sanitizeProseText(raw) {
	let text = cleanText(raw)
		.replace(/\s*—\s*/g, ', ')
		.replace(/--+/g, '-')
		.replace(/\s+,/g, ',')
		.replace(/,\s*,/g, ',');
	text = text.replace(BANNED_REGEX, (match) => {
		const lower = match.toLowerCase();
		if (lower === 'not just') return 'beyond only';
		if (lower === 'whether you are') return 'across practitioners';
		return BANNED_PROSE_MAP.get(lower) || match;
	});
	return text;
}

class PubChemClient {
	constructor(minIntervalMs) {
		this.minIntervalMs = minIntervalMs;
		this.lastRequestAt = 0;
	}

	async request(url, responseType = 'json') {
		for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
			const waitMs = this.lastRequestAt + this.minIntervalMs - Date.now();
			if (waitMs > 0) {
				await sleep(waitMs);
			}
			this.lastRequestAt = Date.now();

			const res = await fetch(url, {
				headers: {
					'User-Agent': 'CoffeeCompendiumPubChemETL/1.0 (+https://pubchem.ncbi.nlm.nih.gov)',
				},
			});

			if (res.status === 429 || res.status === 503) {
				const retryAfterSec = Number(res.headers.get('Retry-After') || '0');
				const backoffMs = Math.max(retryAfterSec * 1000, 1000 * 2 ** attempt);
				console.warn(`[pubchem-etl] HTTP ${res.status} on ${url}; backing off ${backoffMs}ms (attempt ${attempt + 1}/${MAX_RETRIES})`);
				await sleep(backoffMs);
				continue;
			}

			if (!res.ok) {
				throw new Error(`HTTP ${res.status} fetching ${url}`);
			}

			if (responseType === 'buffer') {
				const arr = await res.arrayBuffer();
				return Buffer.from(arr);
			}
			return await res.json();
		}
		throw new Error(`Exceeded ${MAX_RETRIES} retries on ${url}`);
	}
}

function extractExperimentalProps(pugViewJson) {
	const out = {};
	const topSections = pugViewJson?.Record?.Section || [];
	for (const s1 of topSections) {
		for (const s2 of s1.Section || []) {
			for (const s3 of s2.Section || []) {
				const heading = cleanText(s3.TOCHeading);
				const values = [];
				for (const info of s3.Information || []) {
					const str = cleanText(
						(info.Value?.StringWithMarkup || []).map((m) => m.String).join(' ')
					);
					if (str && !values.includes(str)) {
						values.push(str);
					}
				}
				if (heading && values.length > 0) {
					out[heading] = values.slice(0, 3);
				}
			}
		}
	}
	return out;
}

function pickBestDescription(descJson, title) {
	const items = descJson?.InformationList?.Information || [];
	const withDesc = items.filter((item) => typeof item.Description === 'string' && item.Description.trim().length >= 30);
	// Prefer ChEBI or PubChem descriptive summaries without em dashes
	const cleanPreferred = withDesc.find((item) => !/—|--/.test(item.Description));
	if (cleanPreferred) {
		return {
			text: cleanText(cleanPreferred.Description),
			sourceName: cleanText(cleanPreferred.DescriptionSourceName || 'PubChem'),
		};
	}
	if (withDesc[0]) {
		return {
			text: sanitizeProseText(withDesc[0].Description),
			sourceName: cleanText(withDesc[0].DescriptionSourceName || 'PubChem'),
		};
	}
	return {
		text: `${title} is an indexed chemical compound in the NCBI PubChem database.`,
		sourceName: 'PubChem',
	};
}

function pickCleanExperimentalQuote(expProps, fallbackText) {
	const preferredKeys = [
		'Physical Description',
		'Odor',
		'Taste',
		'Odor Threshold',
		'Dissociation Constants',
		'Solubility',
		'Boiling Point',
		'Melting Point',
	];
	for (const key of preferredKeys) {
		const vals = expProps[key] || [];
		for (const v of vals) {
			const clean = cleanText(v);
			if (clean.length >= 25 && clean.length <= 280 && !/—|--/.test(clean)) {
				return { heading: key, text: clean };
			}
		}
	}
	return { heading: 'Compound Summary', text: fallbackText };
}

function formatFormulaSubscript(formula) {
	const subMap = {
		'0': '₀',
		'1': '₁',
		'2': '₂',
		'3': '₃',
		'4': '₄',
		'5': '₅',
		'6': '₆',
		'7': '₇',
		'8': '₈',
		'9': '₉',
	};
	return String(formula || '').replace(/[0-9]/g, (d) => subMap[d] || d);
}

function buildPubChemProse(compound, bronze, citations, verifiedSlugSet) {
	const props = bronze.properties;
	const exp = bronze.experimentalProperties || {};
	const descObj = pickBestDescription(bronze.description, compound.title);
	const descText = sanitizeProseText(descObj.text);

	const formula = props.MolecularFormula || 'N/A';
	const formulaSub = formatFormulaSubscript(formula);
	const mw = props.MolecularWeight || 'N/A';
	const iupac = props.IUPACName || 'Not documented in PubChem';
	const inchiKey = props.InChIKey || 'Not documented in PubChem';
	const smiles = props.ConnectivitySMILES || props.CanonicalSMILES || 'Not documented in PubChem';
	const xlogp = props.XLogP !== undefined && props.XLogP !== null ? String(props.XLogP) : 'Not documented in PubChem';
	const tpsa = props.TPSA !== undefined && props.TPSA !== null ? `${props.TPSA} A^2` : 'Not documented in PubChem';

	const hasRef2 = citations.length > 1;
	const ref2 = hasRef2 ? '[^2]' : '[^1]';

	const validLinks = compound.links.filter((l) => verifiedSlugSet.has(l.href.replace(/^\/|\/$/g, '')));
	const contextLinksPhrase =
		validLinks.length > 0
			? `Within the compendium archive, ${compound.title} connects directly to ${validLinks
					.map((l) => `[${l.title}](${l.href}) (${l.reason})`)
					.join(', ')}.`
			: `Within the compendium archive, ${compound.title} is indexed under verified coffee extraction chemistry.`;

	const lead = `**${compound.title}** (PubChem CID \`${bronze.cid}\`; molecular formula \`${formulaSub}\`; molecular weight \`${mw} g/mol\`) is a coffee chemical constituent classified under the IUPAC name \`${iupac}\`.[^1]`;

	const originContext =
		`${descText}[^1] ${contextLinksPhrase}`;

	const mechLines = [
		`PubChem structural descriptors list a molecular formula of \`${formula}\` (\`${mw} g/mol\`), InChIKey \`${inchiKey}\`, connectivity SMILES \`${smiles}\`, topological polar surface area (TPSA) of \`${tpsa}\`, and computed octanol-water partition coefficient (XLogP) of \`${xlogp}\`.[^1]`,
	];

	const physFacts = [];
	for (const [label, key] of [
		['Boiling point', 'Boiling Point'],
		['Melting point', 'Melting Point'],
		['Aqueous solubility', 'Solubility'],
		['Dissociation constant', 'Dissociation Constants'],
		['Solution pH', 'pH'],
		['Density', 'Density'],
	]) {
		if (exp[key]?.[0]) {
			physFacts.push(`${label}: \`${sanitizeProseText(exp[key][0])}\``);
		}
	}
	if (physFacts.length > 0) {
		mechLines.push(`PubChem experimental property records document ${physFacts.join('; ')}.${ref2}`);
	} else {
		mechLines.push(
			`Experimental boiling point, dissociation constant, and aqueous solubility records are not populated in the retrieved PubChem Experimental Properties section for CID \`${bronze.cid}\`.[^1]`
		);
	}

	const sensoryFacts = [];
	for (const [label, key] of [
		['Physical description', 'Physical Description'],
		['Odor', 'Odor'],
		['Taste', 'Taste'],
		['Odor threshold', 'Odor Threshold'],
	]) {
		if (exp[key]?.[0]) {
			sensoryFacts.push(`${label}: ${sanitizeProseText(exp[key][0])}`);
		}
	}
	let sensoryPara = '';
	if (sensoryFacts.length > 0) {
		sensoryPara = `PubChem sensory and physical property citations record the following characteristics: ${sensoryFacts.join('; ')}.${ref2} `;
	} else {
		sensoryPara = `Specific odor and taste threshold measurements are not documented in the retrieved PubChem Experimental Properties section for ${compound.title}.[^1] `;
	}
	sensoryPara += `Coffee-specific optimal beverage concentration targets (ppm) and roasting development curves are not defined in PubChem and remain governed by cultivar, roast curve, and [Extraction Yield](/science/extraction-yield/) parameters.`;

	const limitationsParts = [];
	if (exp['Decomposition']?.[0]) {
		const decomp = sanitizeProseText(exp['Decomposition'][0]).replace(/\.+$/, '');
		limitationsParts.push(`PubChem hazard and thermal notes report: ${decomp}.${ref2}`);
	}
	limitationsParts.push(
		`Because PubChem archives pure chemical constants rather than roasted coffee matrix equilibria, aqueous partitioning and sensory intensity in brewed coffee depend on matrix solubility (\`XLogP = ${xlogp}\`, \`TPSA = ${tpsa}\`) and beverage buffering such as [Water Alkalinity](/science/water-alkalinity/).[^1]`
	);

	const marginNote = `> **Roaster's Margin Note:** Reference PubChem CID \`${bronze.cid}\` (\`${formulaSub}\`, \`${mw} g/mol\`, \`XLogP ${xlogp}\`) alongside instrumental \`${compound.instrument}\` benchmarks when separating volatile aroma loss from non-volatile solubility during extraction.`;

	return [
		lead,
		'',
		'## Origin & Context',
		'',
		originContext,
		'',
		'## Mechanism & Composition',
		'',
		mechLines.join(' '),
		'',
		'## Sensory & Practical Parameters',
		'',
		sensoryPara,
		'',
		'## Limitations & Edge Cases',
		'',
		limitationsParts.join(' '),
		'',
		marginNote,
		'',
	].join('\n');
}

async function fetchOrLoadCompound(compound, cacheDir, assetsDir, client, refresh) {
	const cachePath = path.join(cacheDir, `${compound.slug}.json`);
	const pngPath = path.join(assetsDir, `${compound.slug}.png`);

	let bronze;
	let fromCache = false;
	if (!refresh && fs.existsSync(cachePath)) {
		bronze = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
		fromCache = true;
	} else {
		const encodedName = encodeURIComponent(compound.queryName);
		const propUrl = `${PUG_REST_BASE}/compound/name/${encodedName}/property/Title,MolecularFormula,MolecularWeight,IUPACName,InChIKey,CanonicalSMILES,XLogP,TPSA/JSON`;
		const propJson = await client.request(propUrl, 'json');
		const props = propJson?.PropertyTable?.Properties?.[0];
		if (!props || !props.CID) {
			throw new Error(`No PubChem CID returned for "${compound.queryName}"`);
		}
		const cid = props.CID;

		const descJson = await client.request(`${PUG_REST_BASE}/compound/cid/${cid}/description/JSON`, 'json');
		const synJson = await client.request(`${PUG_REST_BASE}/compound/cid/${cid}/synonyms/JSON`, 'json');

		let expViewJson = null;
		let experimentalProperties = {};
		try {
			expViewJson = await client.request(
				`${PUG_VIEW_BASE}/data/compound/${cid}/JSON?heading=Experimental+Properties`,
				'json'
			);
			experimentalProperties = extractExperimentalProps(expViewJson);
		} catch (err) {
			console.warn(`[pubchem-etl] Warning: Experimental Properties unavailable for ${compound.slug} (CID ${cid}): ${err.message}`);
		}

		bronze = {
			slug: compound.slug,
			queryName: compound.queryName,
			cid,
			compoundUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
			fetchedAt: new Date().toISOString(),
			properties: props,
			description: descJson,
			synonyms: (synJson?.InformationList?.Information?.[0]?.Synonym || []).slice(0, 15),
			experimentalProperties,
		};

		fs.mkdirSync(path.dirname(cachePath), { recursive: true });
		fs.writeFileSync(cachePath, JSON.stringify(bronze, null, 2) + '\n', 'utf8');
	}

	if (refresh || !fs.existsSync(pngPath)) {
		const pngUrl = `${PUG_REST_BASE}/compound/cid/${bronze.cid}/PNG?image_size=large`;
		const pngBuf = await client.request(pngUrl, 'buffer');
		fs.mkdirSync(path.dirname(pngPath), { recursive: true });
		fs.writeFileSync(pngPath, pngBuf);
	}

	return { bronze, fromCache, pngPath };
}

async function main() {
	const args = process.argv.slice(2);
	const refresh = args.includes('--refresh');

	const projectRoot = process.cwd();
	const cacheDir = path.join(projectRoot, '.cache', 'raw', 'pubchem');
	const assetsDir = path.join(projectRoot, 'src', 'assets', 'molecules');
	const client = new PubChemClient(MIN_REQUEST_INTERVAL_MS);

	console.log(`[pubchem-etl] Ingesting ${COMPOUNDS.length} PubChem compounds (refresh=${refresh})...`);

	const records = [];
	for (const compound of COMPOUNDS) {
		const { bronze, fromCache } = await fetchOrLoadCompound(
			compound,
			cacheDir,
			assetsDir,
			client,
			refresh
		);
		records.push({ compound, bronze });
		console.log(
			`[pubchem-etl] ${fromCache ? 'CACHE' : 'FETCH'} ${compound.slug} -> CID ${bronze.cid} (${bronze.properties.MolecularFormula}, ${bronze.properties.MolecularWeight} g/mol)`
		);
	}

	const db = openWikiDb(projectRoot, { initialize: true });
	const existingVerified = db
		.prepare('SELECT slug FROM entries WHERE verified = 1')
		.all()
		.map((r) => String(r.slug));
	const verifiedSlugSet = new Set([
		...existingVerified,
		...records.map((r) => `science/${r.compound.slug}`),
	]);

	const proseDir = getProseDir(projectRoot);
	let upserted = 0;

	try {
		for (const { compound, bronze } of records) {
			const dbSlug = `science/${compound.slug}`;
			const props = bronze.properties;
			const descObj = pickBestDescription(bronze.description, compound.title);
			const primaryExcerpt = descObj.text.length >= 30
				? descObj.text
				: `${compound.title} (PubChem CID ${bronze.cid}, formula ${props.MolecularFormula}, molecular weight ${props.MolecularWeight} g/mol).`;

			const citations = [
				{
					ref_num: 1,
					source_title: `NCBI PubChem Compound Summary: CID ${bronze.cid} (${compound.title})`,
					deep_url: `${bronze.compoundUrl}#section=Names-and-Identifiers`,
					locator: `CID ${bronze.cid} · ${descObj.sourceName} & Computed Descriptors`,
					verbatim_quote: primaryExcerpt,
				},
			];

			const expQuote = pickCleanExperimentalQuote(bronze.experimentalProperties, primaryExcerpt);
			if (expQuote.text !== primaryExcerpt) {
				citations.push({
					ref_num: 2,
					source_title: `NCBI PubChem Experimental Properties: CID ${bronze.cid} (${expQuote.heading})`,
					deep_url: `${bronze.compoundUrl}#section=Experimental-Properties`,
					locator: `CID ${bronze.cid} · ${expQuote.heading}`,
					verbatim_quote: expQuote.text,
				});
			}

			const formulaSub = formatFormulaSubscript(props.MolecularFormula);
			const specs = {
				'Scientific Discipline': `${compound.discipline} (PubChem CID ${bronze.cid})`,
				'Formula / Symbol': `${formulaSub} (${props.MolecularWeight} g/mol · ${props.IUPACName})`,
				'Standard Unit': compound.unit,
				'Optimal Brew Range': compound.brewRange,
				'Extraction Role': compound.role,
				'Measurement Instrument': compound.instrument,
			};

			const aliasSet = new Set([
				compound.title,
				props.Title,
				props.IUPACName,
				`CID ${bronze.cid}`,
			]);
			for (const syn of (bronze.synonyms || []).slice(0, 6)) {
				if (syn && syn.length <= 48 && !/^\d+-\d+-\d+$/.test(syn)) {
					aliasSet.add(syn);
				}
			}

			const rawDesc = `${compound.title} (${formulaSub}, ${props.MolecularWeight} g/mol, PubChem CID ${bronze.cid}): ${compound.role}.`;
			const description = sanitizeProseText(rawDesc);

			const proseMarkdown = buildPubChemProse(compound, bronze, citations, verifiedSlugSet);
			const prosePath = path.join(proseDir, 'science', `${compound.slug}.md`);
			fs.mkdirSync(path.dirname(prosePath), { recursive: true });
			fs.writeFileSync(prosePath, proseMarkdown, 'utf8');

			upsertWikiEntry(db, {
				slug: dbSlug,
				title: compound.title,
				description,
				subtitle: `${formulaSub} · CID ${bronze.cid}`,
				primary_metric: `MW ${props.MolecularWeight} g/mol | CID ${bronze.cid}`,
				category: 'science',
				roast_tier: compound.tier,
				roast_points: compound.points,
				sponsored: false,
				shop_url: null,
				updated_at: bronze.fetchedAt,
				verified: 1,
				primary_source_title: `NCBI PubChem Compound Summary for CID ${bronze.cid} (${compound.title})`,
				primary_source_url: bronze.compoundUrl,
				source_excerpt: primaryExcerpt,
				reviewed_by: 'pubchem-etl',
				is_keystone: compound.keystone ? 1 : 0,
				tags: compound.tags,
				aliases: Array.from(aliasSet).filter(Boolean),
				specs,
				prompts: ['brewing-science'],
				citations,
			});
			upserted += 1;
		}

		const snapshot = exportDbSnapshot(db, projectRoot);
		const artifacts = generateWikiArtifacts(projectRoot);
		console.log(
			`[pubchem-etl] DONE: Upserted ${upserted} PubChem compounds. Snapshot=${snapshot.entryCount} entries, Pool=${artifacts.poolCount} records.`
		);
	} finally {
		db.close();
	}
}

main().catch((err) => {
	console.error('[pubchem-etl] FAILED:', err);
	process.exit(1);
});
