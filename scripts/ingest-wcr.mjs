import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import {
	exportDbSnapshot,
	getProseDir,
	openWikiDb,
	upsertWikiEntry,
} from '../src/lib/wikiDb.mjs';
import { generateWikiArtifacts } from '../src/lib/wikiGenerator.mjs';

const WCR_ARABICA_URL = 'https://varieties.worldcoffeeresearch.org/arabica';
const REQUEST_DELAY_MS = 1100; // <= 1 req/sec strictly enforced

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

// Priority order per specification; resolved dynamically against the live WCR Arabica index.
const PRIORITY_WCR_SLUGS = [
	'bourbon',
	'typica',
	'geisha-panama',
	'sl28',
	'sl34',
	'pacamara',
	'pacas',
	'caturra',
	'catuai',
	'maragogipe',
	'mundo-novo',
	'laurina',
	'java',
	'ruiru-11',
	'batian',
	'marsellesa',
	'starmaya',
	'villa-sarchi',
	'centroamericano',
	// High-signal secondary cultivars to fill up to 25 live Arabica entries
	's795',
	'tekisic',
	'pache',
	'obata-red',
	'parainema',
	'k7',
	'milenio',
	'casiopea',
	'catigua-mg2',
	'sl14',
];

const LOCAL_SLUG_OVERRIDES = {
	'geisha-panama': 'geisha',
	s795: 'sln-795',
};

const TITLE_OVERRIDES = {
	geisha: 'Geisha',
	'sln-795': 'SLN 795',
	catuai: 'Catuaí',
	centroamericano: 'Centroamericano',
	marsellesa: 'Marsellesa',
	tekisic: 'Tekisic',
	parainema: 'Parainema',
	'obata-red': 'Obata (Red)',
};

const TIER_CALIBRATION = {
	bourbon: { tier: 'Medium-Dark', points: 30, prompts: ['varietal', 'classic-varietal-brewer'], keystone: true },
	typica: { tier: 'Medium-Dark', points: 30, prompts: ['varietal', 'classic-varietal-brewer'], keystone: true },
	geisha: { tier: 'French', points: 15, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: true },
	sl28: { tier: 'City', points: 60, prompts: ['varietal', 'classic-varietal-brewer'], keystone: true },
	caturra: { tier: 'Medium-Dark', points: 30, prompts: ['varietal', 'classic-varietal-brewer'], keystone: false },
	sl34: { tier: 'City', points: 60, prompts: ['varietal', 'classic-varietal-brewer'], keystone: false },
	pacamara: { tier: 'City', points: 60, prompts: ['varietal', 'classic-varietal-brewer'], keystone: true },
	pacas: { tier: 'City', points: 60, prompts: ['varietal', 'classic-varietal-brewer'], keystone: false },
	catuai: { tier: 'Medium-Dark', points: 30, prompts: ['varietal', 'classic-varietal-brewer'], keystone: false },
	maragogipe: { tier: 'City', points: 60, prompts: ['varietal', 'classic-varietal-brewer'], keystone: false },
	'mundo-novo': { tier: 'Medium-Dark', points: 30, prompts: ['varietal', 'classic-varietal-brewer'], keystone: false },
	java: { tier: 'City', points: 60, prompts: ['varietal', 'classic-varietal-brewer'], keystone: false },
	'ruiru-11': { tier: 'Nordic', points: 85, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
	batian: { tier: 'Nordic', points: 85, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
	marsellesa: { tier: 'Nordic', points: 85, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
	starmaya: { tier: 'Ultralight', points: 100, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
	'villa-sarchi': { tier: 'City', points: 60, prompts: ['varietal', 'classic-varietal-brewer'], keystone: false },
	centroamericano: { tier: 'Nordic', points: 85, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
	'sln-795': { tier: 'Nordic', points: 85, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
	tekisic: { tier: 'Ultralight', points: 100, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
	pache: { tier: 'Nordic', points: 85, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
	'obata-red': { tier: 'Ultralight', points: 100, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
	parainema: { tier: 'Ultralight', points: 100, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
	k7: { tier: 'Nordic', points: 85, prompts: ['varietal', 'classic-varietal-brewer'], keystone: false },
	milenio: { tier: 'Ultralight', points: 100, prompts: ['varietal', 'rare-cultivar-ferment'], keystone: false },
};

function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanText(raw) {
	return String(raw || '')
		.replace(/\u00ad/g, '')
		.replace(/\u200b/g, '')
		.replace(/\s+/g, ' ')
		.replace(/([a-z0-9][.!?])([A-Z][a-z])/g, '$1 $2')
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

function splitParagraphs($, el) {
	const ps = $(el).find('p');
	if (ps.length > 0) {
		return ps
			.map((_, p) => cleanText($(p).text()))
			.get()
			.filter(Boolean);
	}
	const single = cleanText($(el).text());
	return single ? [single] : [];
}

function splitSentences(text) {
	return cleanText(text)
		.split(/(?<=[.!?])\s+(?=[A-Z0-9“"])/)
		.map((s) => s.trim())
		.filter(Boolean);
}

function pickCleanVerbatimQuote(candidates) {
	for (const raw of candidates) {
		if (!raw) continue;
		for (const sentence of splitSentences(raw)) {
			if (
				sentence.length >= 30 &&
				sentence.length <= 280 &&
				!/—|--/.test(sentence) &&
				!/[\u00ad\u200b]/.test(sentence)
			) {
				return sentence;
			}
		}
		const whole = cleanText(raw);
		if (
			whole.length >= 30 &&
			whole.length <= 280 &&
			!/—|--/.test(whole) &&
			!/[\u00ad\u200b]/.test(whole)
		) {
			return whole;
		}
	}
	return null;
}

function makeTextFragmentUrl(deepUrl, quote) {
	const words = cleanText(quote).replace(/[“”"()]/g, '').split(/\s+/).filter(Boolean);
	const slice = words.slice(0, Math.min(8, words.length)).join(' ');
	return `${deepUrl}#:~:text=${encodeURIComponent(slice)}`;
}

class RateLimitedFetcher {
	constructor(delayMs) {
		this.delayMs = delayMs;
		this.lastFetchAt = 0;
	}

	async fetchText(url) {
		const waitMs = this.lastFetchAt + this.delayMs - Date.now();
		if (waitMs > 0) {
			await sleep(waitMs);
		}
		this.lastFetchAt = Date.now();
		const res = await fetch(url, {
			headers: {
				'User-Agent': 'CoffeeCompendiumETL/1.0 (+https://worldcoffeeresearch.org)',
				Accept: 'text/html,application/xhtml+xml',
			},
		});
		if (!res.ok) {
			throw new Error(`HTTP ${res.status} fetching ${url}`);
		}
		return { status: res.status, html: await res.text() };
	}
}

async function loadOrFetchBronze(cachePath, url, fetcher, refresh) {
	if (!refresh && fs.existsSync(cachePath)) {
		return { cached: true, payload: JSON.parse(fs.readFileSync(cachePath, 'utf8')) };
	}
	const { status, html } = await fetcher.fetchText(url);
	const payload = {
		url,
		fetchedAt: new Date().toISOString(),
		httpStatus: status,
		html,
	};
	fs.mkdirSync(path.dirname(cachePath), { recursive: true });
	fs.writeFileSync(cachePath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
	return { cached: false, payload };
}

function parseAltitudeScaleTable($, optimalAltCard) {
	const tableText = cleanText(optimalAltCard.find('.prose').text());
	const lat5N5S = tableText.match(/Latitude 5°N to 5°S\s*(.+?)(?=Latitude 5)/i)?.[1]?.trim() || '';
	const lat5to15 = tableText.match(/Latitude 5\s*[–-]\s*15°N or 5\s*[–-]\s*15°S\s*(.+?)(?=Latitude >15)/i)?.[1]?.trim() || '';
	const latOver15 = tableText.match(/Latitude >15°S or >15°N\s*(.+)$/i)?.[1]?.trim() || '';
	return { lat5N5S, lat5to15, latOver15 };
}

function extractMetersForLevel(bandText, level) {
	if (!bandText) return '';
	const normalizedLevel = level.trim().toLowerCase();
	const escaped = normalizedLevel.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
	const pattern = new RegExp(`(?<!-)${escaped}\\s*:\\s*([<>]?\\s*[0-9]+(?:\\s*[–-]\\s*[0-9]+)?m)`, 'i');
	const m = bandText.match(pattern);
	return m ? m[1].replace(/\s*[–-]\s*/g, '-').replace(/\s+/g, '') : '';
}

function formatOptimalAltitudeSpec(wcrAltLabel, altTable) {
	if (!wcrAltLabel || /^(unknown|not applicable)$/i.test(wcrAltLabel)) {
		return wcrAltLabel || 'Not documented in WCR';
	}
	const parts = wcrAltLabel.split(',').map((s) => s.trim()).filter(Boolean);
	const eqRanges = parts
		.map((lvl) => {
			const m5 = extractMetersForLevel(altTable.lat5N5S, lvl);
			return m5 ? `${lvl} (${m5} at 0-5°)` : lvl;
		})
		.filter(Boolean);
	if (parts.length === 1) {
		const m5 = extractMetersForLevel(altTable.lat5N5S, parts[0]);
		const m15 = extractMetersForLevel(altTable.lat5to15, parts[0]);
		if (m5 && m15) {
			return `${parts[0]} (${m5} at 0-5° lat; ${m15} at 5-15°)`;
		}
	}
	return eqRanges.join('; ') || wcrAltLabel;
}

function parseWcrVarietyPage(html, deepUrl) {
	const cleanedHtml = String(html || '').replace(/\u00ad/g, '').replace(/\u200b/g, '');
	const $ = cheerio.load(cleanedHtml);

	const h1 = cleanText($('h1').first().text());
	const nextAfterH1 = $('h1').first().next();
	const subtitle =
		nextAfterH1.length && !nextAfterH1.is('h2')
			? cleanText(nextAfterH1.text())
			: '';
	const heroSummary = cleanText($('h2').first().text());

	const traits = {};
	const traitParagraphs = {};
	let optimalAltTable = { lat5N5S: '', lat5to15: '', latOver15: '' };

	$('span.uppercase').each((_, el) => {
		const label = cleanText($(el).clone().children().remove().end().text());
		const card = $(el).closest('.flex.items-center.justify-between').parent();
		if (card.length && card.children().length >= 2) {
			const val = cleanText(card.children().eq(1).text());
			if (label && val) {
				traits[label] = val;
			}
			if (/^Optimal Altitude$/i.test(label)) {
				optimalAltTable = parseAltitudeScaleTable($, card);
			}
		}
	});

	$('div.bg-foam').each((_, el) => {
		const label = cleanText($(el).children().first().clone().children().remove().end().text());
		const valEl = $(el).next();
		if (label && valEl.length) {
			const paras = splitParagraphs($, valEl);
			traits[label] = paras.join(' ');
			traitParagraphs[label] = paras;
		}
	});

	return {
		h1,
		subtitle,
		heroSummary,
		deepUrl,
		traits,
		traitParagraphs,
		optimalAltTable,
	};
}

function deriveVarietalTags(parsed, localSlug) {
	const tags = new Set(['arabica-cultivar', 'wcr-catalog']);
	const genetic = `${parsed.traits['Genetic Description'] || ''} ${parsed.traits['Lineage'] || ''}`.toLowerCase();
	const rust = (parsed.traits['Coffee leaf rust'] || '').toLowerCase();

	if (genetic.includes('bourbon')) tags.add('bourbon-lineage');
	if (genetic.includes('typica')) tags.add('typica-lineage');
	if (genetic.includes('ethiopian')) {
		tags.add('heirloom-landrace');
		tags.add('ethiopia');
	}
	if (
		genetic.includes('introgressed') ||
		genetic.includes('hybrid') ||
		genetic.includes('catimor') ||
		genetic.includes('sarchimor') ||
		genetic.includes(' x ')
	) {
		tags.add('hybrid-cultivar');
	}
	if (rust.includes('resistant') && !rust.includes('low resistance')) {
		tags.add('rust-resistant');
	}
	if (['sl28', 'sl34', 'ruiru-11', 'batian', 'k7'].includes(localSlug)) {
		tags.add('kenya');
	}
	return Array.from(tags).sort();
}

function linkVerifiedVarietals(text, selfLocalSlug, verifiedVarietalSet) {
	const replacements = [
		['Villa Sarchi', '/varietals/villa-sarchi/'],
		['Mundo Novo', '/varietals/mundo-novo/'],
		['Ruiru 11', '/varietals/ruiru-11/'],
		['Centroamericano', '/varietals/centroamericano/'],
		['Marsellesa', '/varietals/marsellesa/'],
		['Maragogipe', '/varietals/maragogipe/'],
		['Pacamara', '/varietals/pacamara/'],
		['Caturra', '/varietals/caturra/'],
		['Bourbon', '/varietals/bourbon/'],
		['Typica', '/varietals/typica/'],
		['Catuai', '/varietals/catuai/'],
		['Catuaí', '/varietals/catuai/'],
		['Pacas', '/varietals/pacas/'],
		['Pache', '/varietals/pache/'],
		['Geisha', '/varietals/geisha/'],
		['SL28', '/varietals/sl28/'],
		['SL34', '/varietals/sl34/'],
		['Java', '/varietals/java/'],
		['Batian', '/varietals/batian/'],
		['Starmaya', '/varietals/starmaya/'],
	];

	const usedTargets = new Set();
	// Never rewrite inside inline code backticks or existing markdown links.
	const parts = text.split(/(`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
	return parts
		.map((part, idx) => {
			if (idx % 2 === 1) return part;
			let seg = part;
			for (const [term, href] of replacements) {
				const targetBare = href.replace(/^\/varietals\/|\/$/g, '');
				if (targetBare === selfLocalSlug || !verifiedVarietalSet.has(`varietals/${targetBare}`)) {
					continue;
				}
				if (usedTargets.has(href)) continue;
				const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
				const re = new RegExp(`(?<!\\[)\\b${escaped}\\b(?!\\]|\\()`, 'g');
				let matched = false;
				seg = seg.replace(re, (m) => {
					if (matched) return m;
					matched = true;
					usedTargets.add(href);
					return `[${m}](${href})`;
				});
			}
			return seg;
		})
		.join('');
}

function buildWcrProse(parsed, localSlug, title, citations, verifiedVarietalSet) {
	const t = parsed.traits;
	const tp = parsed.traitParagraphs;
	const hasRef2 = citations.length > 1;
	const citeTag2 = hasRef2 ? '[^2]' : '[^1]';

	const hero = sanitizeProseText(parsed.heroSummary);
	const geneticDesc = sanitizeProseText(t['Genetic Description'] || 'Not documented in WCR');
	const lineage = sanitizeProseText(t['Lineage'] || 'Not documented in WCR');
	const breeder = sanitizeProseText(t['Breeder'] || '');
	const historyParas = (tp['History'] || []).map(sanitizeProseText).filter(Boolean);
	const addAgron = sanitizeProseText(t['Additional agronomic information'] || '');

	const stature = sanitizeProseText(t['Stature'] || 'Unknown');
	const leafTip = sanitizeProseText(t['Leaf tip color'] || 'Unknown');
	const beanSize = sanitizeProseText(t['Bean Size'] || 'Unknown');
	const yieldPot = sanitizeProseText(t['Yield Potential'] || 'Unknown');
	const qualHigh = sanitizeProseText(t['Quality potential at high altitude'] || 'Unknown');
	const optAltRaw = sanitizeProseText(t['Optimal Altitude'] || 'Unknown');
	const optAltFormatted = formatOptimalAltitudeSpec(optAltRaw, parsed.optimalAltTable);
	const rust = sanitizeProseText(t['Coffee leaf rust'] || 'Unknown');
	const nematode = sanitizeProseText(t['Nematode'] || 'Unknown');
	const cbd = sanitizeProseText(t['Coffee Berry Disease'] || 'Unknown');
	const firstProd = sanitizeProseText(t['Year of first production'] || 'Unknown');
	const nutrition = sanitizeProseText(t['Nutrition requirement'] || 'Unknown');
	const ripening = sanitizeProseText(t['Ripening of fruit'] || 'Unknown');
	const outturn = sanitizeProseText(t['Cherry to green bean outturn'] || 'Unknown');
	const density = sanitizeProseText(t['Planting density'] || 'Unknown');

	const leadText = hero
		? `**${title}** is a cultivated [Arabica](/varietals/arabica/) (*Coffea arabica*) variety cataloged by World Coffee Research: ${hero.charAt(0).toLowerCase()}${hero.slice(1)}[^1]`
		: `**${title}** is a cultivated [Arabica](/varietals/arabica/) (*Coffea arabica*) variety documented in the World Coffee Research Coffee Varieties Catalog.[^1]`;

	let originBody = '';
	if (historyParas.length > 0) {
		originBody = `${historyParas.join(' ')}${citeTag2}`;
	} else {
		originBody = `Detailed historical origin narratives are not documented in the World Coffee Research catalog record for ${title}.[^1]`;
	}
	const lineageClause =
		breeder && !/^none$/i.test(breeder)
			? `World Coffee Research classifies its genetic group as \`${geneticDesc}\`, with documented lineage \`${lineage}\` and recorded breeder \`${breeder}\`.`
			: `World Coffee Research classifies its genetic group as \`${geneticDesc}\`, with documented lineage \`${lineage}\` (no formal institutional breeder is recorded in the WCR entry).`;
	originBody = `${originBody} ${lineageClause}[^1]`;

	const mechanismBody =
		`According to World Coffee Research morphological descriptors, ${title} exhibits \`${stature}\` tree stature, \`${leafTip}\` new leaf tip coloration, \`${beanSize}\` bean size, and \`${yieldPot}\` yield potential.[^1] ` +
		`Agronomic benchmarks recorded in the catalog list first fruit production in \`${firstProd}\`, \`${nutrition}\` nutrition demand, \`${ripening}\` fruit ripening timing, \`${outturn}\` cherry-to-green-bean outturn, and a recommended planting density of \`${density}\`.[^1]`;

	const sensoryBody =
		`World Coffee Research rates ${title}'s quality potential at high altitude as \`${qualHigh}\`, with optimal cultivation altitude classified as \`${optAltFormatted}\`.[^1] ` +
		`Specific cupping flavor descriptors, green moisture percentages, sieve screen numbers, roast curves, and brewing recipes are not documented in the WCR botanical catalog record for ${title}.[^1]`;

	const limitationParts = [
		`Disease and pest ratings published by World Coffee Research list coffee leaf rust (*Hemileia vastatrix*) reaction as \`${rust}\`, nematode (*Meloidogyne* spp. / *Pratylenchus* spp.) status as \`${nematode}\`, and Coffee Berry Disease (*Colletotrichum kahawae*) reaction as \`${cbd}\`.[^1]`,
	];
	if (addAgron) {
		limitationParts.push(`${addAgron}${citeTag2}`);
	} else {
		limitationParts.push(
			`Additional location-specific trial notes are not documented in the WCR catalog record for ${title}.[^1]`
		);
	}

	const marginNote = `> **Roaster's Margin Note:** WCR records ${title} bean size as \`${beanSize}\`, high-altitude quality potential as \`${qualHigh}\`, and optimal altitude as \`${optAltRaw}\`; evaluate physical green density and screen distribution prior to profiling because roast and brew parameters are not specified by WCR.`;

	const sections = [
		linkVerifiedVarietals(leadText, localSlug, verifiedVarietalSet),
		'',
		'## Origin & Context',
		'',
		linkVerifiedVarietals(originBody, localSlug, verifiedVarietalSet),
		'',
		'## Mechanism & Composition',
		'',
		linkVerifiedVarietals(mechanismBody, localSlug, verifiedVarietalSet),
		'',
		'## Sensory & Practical Parameters',
		'',
		linkVerifiedVarietals(sensoryBody, localSlug, verifiedVarietalSet),
		'',
		'## Limitations & Edge Cases',
		'',
		linkVerifiedVarietals(limitationParts.join(' '), localSlug, verifiedVarietalSet),
		'',
		marginNote,
	];

	return `${sections.join('\n')}\n`;
}

async function main() {
	const args = process.argv.slice(2);
	const refresh = args.includes('--refresh');
	const limitArg = args.find((a) => a.startsWith('--limit='));
	const limit = limitArg ? Math.min(25, Math.max(1, Number(limitArg.split('=')[1]) || 25)) : 25;

	const projectRoot = process.cwd();
	const cacheDir = path.join(projectRoot, '.cache', 'raw', 'wcr');
	const fetcher = new RateLimitedFetcher(REQUEST_DELAY_MS);

	console.log(`[wcr-etl] Fetching WCR Arabica landing page (refresh=${refresh}, limit=${limit})...`);
	const arabicaIndexRes = await loadOrFetchBronze(
		path.join(cacheDir, '_index-arabica.json'),
		WCR_ARABICA_URL,
		fetcher,
		refresh
	);
	const $arabica = cheerio.load(arabicaIndexRes.payload.html);
	let catalogUrl = '';
	$arabica('a[href]').each((_, el) => {
		const href = $arabica(el).attr('href') || '';
		if (/\/arabica\/varieties\/?$/i.test(href)) {
			catalogUrl = new URL(href, WCR_ARABICA_URL).toString();
		}
	});
	if (!catalogUrl) {
		throw new Error('Could not dynamically discover /arabica/varieties catalog link from WCR /arabica');
	}

	console.log(`[wcr-etl] Discovered catalog index URL: ${catalogUrl}`);
	const catalogIndexRes = await loadOrFetchBronze(
		path.join(cacheDir, '_index-varieties.json'),
		catalogUrl,
		fetcher,
		refresh
	);
	const $cat = cheerio.load(catalogIndexRes.payload.html);
	const discoveredBySlug = new Map();
	$cat('a[href]').each((_, el) => {
		const href = $cat(el).attr('href') || '';
		const full = new URL(href, catalogUrl).toString();
		const m = full.match(/^https:\/\/varieties\.worldcoffeeresearch\.org\/varieties\/([a-z0-9-]+)\/?$/i);
		if (m) {
			const wcrSlug = m[1].toLowerCase();
			const label = cleanText($cat(el).text());
			if (!discoveredBySlug.has(wcrSlug)) {
				discoveredBySlug.set(wcrSlug, { wcrSlug, deepUrl: full, label });
			}
		}
	});
	console.log(`[wcr-etl] Discovered ${discoveredBySlug.size} live variety URLs in WCR Arabica catalog.`);

	const selected = [];
	const seenWcr = new Set();
	for (const wcrSlug of PRIORITY_WCR_SLUGS) {
		if (selected.length >= limit) break;
		const hit = discoveredBySlug.get(wcrSlug);
		if (hit && !seenWcr.has(wcrSlug)) {
			seenWcr.add(wcrSlug);
			selected.push(hit);
		}
	}
	for (const [wcrSlug, hit] of discoveredBySlug.entries()) {
		if (selected.length >= limit) break;
		if (seenWcr.has(wcrSlug)) continue;
		if (/canephora|rootstock/i.test(hit.label)) continue;
		seenWcr.add(wcrSlug);
		selected.push(hit);
	}

	console.log(`[wcr-etl] Selected ${selected.length} varieties for Bronze -> Silver ingestion.`);

	// First pass: fetch/cache all selected pages and parse them.
	const parsedRecords = [];
	for (const item of selected) {
		const localSlug = LOCAL_SLUG_OVERRIDES[item.wcrSlug] || item.wcrSlug;
		const bronzePath = path.join(cacheDir, `${localSlug}.json`);
		const { cached, payload } = await loadOrFetchBronze(bronzePath, item.deepUrl, fetcher, refresh);
		const parsed = parseWcrVarietyPage(payload.html, item.deepUrl);
		const title = TITLE_OVERRIDES[localSlug] || parsed.h1 || item.label || localSlug;
		parsedRecords.push({ item, localSlug, title, parsed, cached, fetchedAt: payload.fetchedAt });
		console.log(
			`[wcr-etl] ${cached ? 'CACHE' : 'FETCH'} ${localSlug} <- ${item.deepUrl} (Bean Size: ${parsed.traits['Bean Size'] || 'N/A'})`
		);
	}

	const db = openWikiDb(projectRoot, { initialize: true });
	const existingVerified = db
		.prepare("SELECT slug FROM entries WHERE verified = 1")
		.all()
		.map((r) => String(r.slug));
	const verifiedVarietalSet = new Set([
		...existingVerified,
		...parsedRecords.map((r) => `varietals/${r.localSlug}`),
	]);

	const proseDir = getProseDir(projectRoot);
	let upserted = 0;

	try {
		for (const rec of parsedRecords) {
			const { localSlug, title, parsed } = rec;
			const dbSlug = `varietals/${localSlug}`;
			const t = parsed.traits;

			const primaryQuote = pickCleanVerbatimQuote([
				parsed.heroSummary,
				t['History'],
				t['Additional agronomic information'],
				`${parsed.h1}: Stature ${t['Stature'] || 'Unknown'}, Bean Size ${t['Bean Size'] || 'Unknown'}, Coffee leaf rust ${t['Coffee leaf rust'] || 'Unknown'}.`,
			]);
			if (!primaryQuote) {
				throw new Error(`Could not extract clean verbatim quote for ${dbSlug}`);
			}

			const citations = [
				{
					ref_num: 1,
					source_title: `World Coffee Research, Coffee Varieties Catalog: ${parsed.h1 || title}`,
					deep_url: makeTextFragmentUrl(parsed.deepUrl, primaryQuote),
					locator: 'Morphology, Agronomy & Summary',
					verbatim_quote: primaryQuote,
				},
			];

			const secondaryQuote = pickCleanVerbatimQuote([
				t['History'],
				t['Additional agronomic information'],
			]);
			if (secondaryQuote && secondaryQuote !== primaryQuote) {
				citations.push({
					ref_num: 2,
					source_title: `World Coffee Research, Coffee Varieties Catalog: ${parsed.h1 || title} (Background)`,
					deep_url: makeTextFragmentUrl(parsed.deepUrl, secondaryQuote),
					locator: 'Background & Agronomic Notes',
					verbatim_quote: secondaryQuote,
				});
			}

			const cal = TIER_CALIBRATION[localSlug] || {
				tier: 'Nordic',
				points: 85,
				prompts: ['varietal', 'rare-cultivar-ferment'],
				keystone: false,
			};

			const aliasSet = new Set([title, parsed.h1]);
			if (parsed.subtitle && !/^(catimor|sarchimor)$/i.test(parsed.subtitle)) {
				aliasSet.add(parsed.subtitle);
			}
			if (localSlug === 'geisha') {
				aliasSet.add('Gesha');
				aliasSet.add('Geisha (Panama)');
				aliasSet.add('T2722');
			}
			if (localSlug === 'sln-795') {
				aliasSet.add('S795');
				aliasSet.add('Selection 3');
				aliasSet.add('S.795');
			}
			if (localSlug === 'catuai') aliasSet.add('Catuai');
			if (localSlug === 'centroamericano') aliasSet.add('Centroamericano H1');
			if (localSlug === 'milenio') aliasSet.add('Milenio H10');

			const geneticLineageParts = [
				sanitizeProseText(t['Genetic Description'] || ''),
				sanitizeProseText(t['Lineage'] || ''),
			].filter(Boolean);
			const geneticLineage = Array.from(new Set(geneticLineageParts)).join('; ') || 'Not documented in WCR';

			const specs = {
				Species: 'Coffea arabica',
				'Genetic Lineage': geneticLineage,
				Stature: sanitizeProseText(t['Stature'] || 'Unknown'),
				'Optimal Altitude (MASL)': formatOptimalAltitudeSpec(
					sanitizeProseText(t['Optimal Altitude'] || 'Unknown'),
					parsed.optimalAltTable
				),
				'Leaf Rust Resistance': sanitizeProseText(t['Coffee leaf rust'] || 'Unknown'),
				'Bean Screen Size': sanitizeProseText(t['Bean Size'] || 'Unknown'),
			};

			const rawDesc = parsed.heroSummary
				? sanitizeProseText(parsed.heroSummary)
				: `${title} is a Coffea arabica cultivar documented in the World Coffee Research catalog (${specs['Genetic Lineage']}).`;
			const description = rawDesc.length > 220 ? `${rawDesc.slice(0, 217).trim()}...` : rawDesc;

			const proseMarkdown = buildWcrProse(parsed, localSlug, title, citations, verifiedVarietalSet);
			const prosePath = path.join(proseDir, 'varietals', `${localSlug}.md`);
			fs.mkdirSync(path.dirname(prosePath), { recursive: true });
			fs.writeFileSync(prosePath, proseMarkdown, 'utf8');

			upsertWikiEntry(db, {
				slug: dbSlug,
				title,
				description,
				subtitle: parsed.subtitle || null,
				primary_metric: `Bean: ${specs['Bean Screen Size']} | Rust: ${specs['Leaf Rust Resistance']}`,
				category: 'varietals',
				roast_tier: cal.tier,
				roast_points: cal.points,
				sponsored: false,
				shop_url: null,
				updated_at: rec.fetchedAt,
				verified: 1,
				primary_source_title: `World Coffee Research: ${parsed.h1 || title} Arabica Variety Dossier`,
				primary_source_url: parsed.deepUrl,
				source_excerpt: primaryQuote,
				reviewed_by: 'wcr-etl',
				is_keystone: cal.keystone ? 1 : 0,
				tags: deriveVarietalTags(parsed, localSlug),
				aliases: Array.from(aliasSet).filter(Boolean),
				specs,
				prompts: cal.prompts,
				citations,
			});
			upserted += 1;
		}

		const snapshot = exportDbSnapshot(db, projectRoot);
		const artifacts = generateWikiArtifacts(projectRoot);
		console.log(
			`[wcr-etl] DONE: Upserted ${upserted} WCR varietals. Snapshot=${snapshot.entryCount} entries, Pool=${artifacts.poolCount} records.`
		);
	} finally {
		db.close();
	}
}

main().catch((err) => {
	console.error('[wcr-etl] FAILED:', err);
	process.exit(1);
});
