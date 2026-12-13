import type { RoastTier } from './coffeeMeta';
import type { PoolEntry, PromptDef } from './cremalionMatcher';

export const DAILY_EPOCH_UTC = '2026-12-13';
const TELEMETRY_STORAGE_KEY = 'cremalion-telemetry-v1';

export type GameMode = 'daily' | 'endless';

export interface FlightPrompt extends PromptDef {
	eligibleSlugs: string[];
	targetEntry: PoolEntry;
}

export interface StoredRoundOutcome {
	promptId: string;
	question: string;
	guessText: string;
	entrySlug: string | null;
	targetSlug: string | null;
	points: number;
	timedOut?: boolean;
	skipped?: boolean;
}

export interface StoredDailyRun {
	dateKey: string;
	dailyNumber: number;
	totalScore: number;
	casualMode: boolean;
	completedAt: string;
	outcomes: StoredRoundOutcome[];
}

export interface CremalionTelemetry {
	completedDailyDates: string[];
	currentStreak: number;
	bestStreak: number;
	bestScore: number;
	discoveredSlugs: string[];
	dailyRuns: Record<string, StoredDailyRun>;
}

interface PromptTemplate extends PromptDef {
	match: (entry: PoolEntry) => boolean;
}

const PROMPT_CATALOG: PromptTemplate[] = [
	{
		id: 'varietal',
		question: 'Name a specialty coffee varietal or species',
		hint: 'Think beyond the supermarket bag: heirloom, hybrid, or wild Coffea lineage.',
		match: (e) => e.prompts.includes('varietal'),
	},
	{
		id: 'processing',
		question: 'Name a coffee processing or fermentation method',
		hint: 'How cherry fruit and mucilage are transformed before green milling.',
		match: (e) => e.prompts.includes('processing'),
	},
	{
		id: 'brewing-science',
		question: 'Name a manual coffee brewer or extraction concept',
		hint: 'Immersion, flat-bottom, conical, water chemistry, or coffee compounds.',
		match: (e) => e.prompts.includes('brewing-science'),
	},
	{
		id: 'rare-cultivar-ferment',
		question: 'Name an ultra-rare coffee cultivar or experimental fermentation',
		hint: 'Careful of the obvious competition-lot trap; reach deeper into the lab.',
		match: (e) => e.prompts.includes('rare-cultivar-ferment'),
	},
	{
		id: 'classic-varietal-brewer',
		question: 'Name a classic coffee varietal or pour-over brewer',
		hint: 'Foundational cultivars and iconic benchtop drippers.',
		match: (e) => e.prompts.includes('classic-varietal-brewer'),
	},
	{
		id: 'rust-resistant-cultivar',
		question: 'Name a leaf-rust-resistant or tolerant Arabica cultivar',
		hint: 'Selections rated Intermediate or Highly Resistant against Hemileia vastatrix in WCR.',
		match: (e) =>
			e.category === 'varietals' &&
			/highly resistant|intermediate resistance/i.test(e.specs?.['Leaf Rust Resistance'] || ''),
	},
	{
		id: 'volatile-aroma-compound',
		question: 'Name a volatile coffee aroma compound',
		hint: 'Monoterpenes, thiols, furanones, diketones, or phenols cataloged in PubChem.',
		match: (e) =>
			e.category === 'science' &&
			/volatile|monoterpene|methoxyphenol|furan thiol|furanone|diketone/i.test(
				e.specs?.['Scientific Discipline'] || ''
			),
	},
	{
		id: 'coffee-acid-chemistry',
		question: 'Name an organic, inorganic, or phenolic acid in coffee',
		hint: 'Acids driving cup brightness, astringency, or fermentation balance.',
		match: (e) =>
			e.category === 'science' && /acid/i.test(e.specs?.['Scientific Discipline'] || e.title),
	},
	{
		id: 'hybrid-cultivar',
		question: 'Name a bred or introgressed hybrid coffee cultivar',
		hint: 'F1 hybrids, Sarchimors, Catimors, or intentional crossbred selections.',
		match: (e) =>
			e.category === 'varietals' &&
			/hybrid|introgressed|catimor|sarchimor|\bx\b/i.test(e.specs?.['Genetic Lineage'] || ''),
	},
	{
		id: 'compact-arabica',
		question: 'Name a dwarf or compact-stature Arabica cultivar',
		hint: 'Short-internode cultivars suited to higher planting density.',
		match: (e) =>
			e.category === 'varietals' && /dwarf|compact/i.test(e.specs?.Stature || ''),
	},
	{
		id: 'large-seed-cultivar',
		question: 'Name a Large or Very Large bean-size Arabica cultivar',
		hint: 'Cultivars graded Large or Very Large on the WCR seed reference scale.',
		match: (e) =>
			e.category === 'varietals' && /large/i.test(e.specs?.['Bean Screen Size'] || ''),
	},
	{
		id: 'heirloom-wild-coffee',
		question: 'Name an heirloom landrace or wild diploid Coffea species',
		hint: 'Ethiopian landraces, heritage lineages, or wild non-Arabica Coffea taxa.',
		match: (e) =>
			e.category === 'varietals' &&
			/ethiopian|landrace|diploid|wild|bourbon-typica/i.test(
				`${e.specs?.['Genetic Lineage'] || ''} ${e.specs?.Species || ''}`
			),
	},
];

export function getUtcDateKey(date = new Date()): string {
	return date.toISOString().slice(0, 10);
}

function parseUtcDayNumber(dateKey: string): number {
	const [y, m, d] = dateKey.split('-').map(Number);
	return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
}

export function addUtcDays(dateKey: string, deltaDays: number): string {
	const ms = parseUtcDayNumber(dateKey) * 86_400_000 + deltaDays * 86_400_000;
	return new Date(ms).toISOString().slice(0, 10);
}

export function getDailyNumber(dateKey: string): number {
	const diff = parseUtcDayNumber(dateKey) - parseUtcDayNumber(DAILY_EPOCH_UTC);
	return Math.max(1, diff + 1);
}

export function hashString32(input: string): number {
	let h = 2166136261;
	for (let i = 0; i < input.length; i += 1) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

export function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
	const arr = [...items];
	for (let i = arr.length - 1; i > 0; i -= 1) {
		const j = Math.floor(rng() * (i + 1));
		[arr[i], arr[j]] = [arr[j], arr[i]];
	}
	return arr;
}

/**
 * Deterministically builds a 5-round flight with zero duplicate prompts and zero duplicate target slugs.
 */
export function buildFlight({
	mode,
	dateKey,
	entries,
	basePrompts,
	roundCount = 5,
}: {
	mode: GameMode;
	dateKey: string;
	entries: PoolEntry[];
	basePrompts: PromptDef[];
	roundCount?: number;
}): FlightPrompt[] {
	const seed =
		mode === 'daily'
			? hashString32(`cremalion-daily-${dateKey}`)
			: (Math.floor(Math.random() * 0xffffffff) ^ Date.now()) >>> 0;
	const rng = mulberry32(seed);

	// Merge any unexpected base prompts while prioritizing our full curated catalog.
	const catalogById = new Map<string, PromptTemplate>();
	for (const p of PROMPT_CATALOG) {
		catalogById.set(p.id, p);
	}
	for (const bp of basePrompts) {
		if (!catalogById.has(bp.id)) {
			catalogById.set(bp.id, {
				...bp,
				match: (e) => e.prompts.includes(bp.id),
			});
		}
	}

	const viablePrompts = Array.from(catalogById.values())
		.map((tmpl) => ({
			tmpl,
			eligible: entries.filter((e) => tmpl.match(e)),
		}))
		.filter((item) => item.eligible.length >= 4);

	// Prefer prompts that have at least one Ultralight target while still mixing domains cleanly.
	const withUltralight = shuffleWithRng(
		viablePrompts.filter((v) => v.eligible.some((e) => e.roast_tier === 'Ultralight')),
		rng
	);
	const withoutUltralight = shuffleWithRng(
		viablePrompts.filter((v) => !v.eligible.some((e) => e.roast_tier === 'Ultralight')),
		rng
	);

	// Interleave up to 1 non-Ultralight domain prompt (e.g. processing/acids) when available for domain breadth.
	const candidateOrder =
		withoutUltralight.length > 0
			? [...withUltralight.slice(0, 4), withoutUltralight[0], ...withUltralight.slice(4), ...withoutUltralight.slice(1)]
			: withUltralight;

	const selected: FlightPrompt[] = [];
	const usedPromptIds = new Set<string>();
	const usedTargetSlugs = new Set<string>();

	for (const item of candidateOrder) {
		if (selected.length >= roundCount) break;
		if (usedPromptIds.has(item.tmpl.id)) continue;

		const remainingTargets = item.eligible.filter((e) => !usedTargetSlugs.has(e.slug));
		const targetPool = remainingTargets.length > 0 ? remainingTargets : item.eligible;
		const maxPts = Math.max(...targetPool.map((e) => e.roast_points));
		const topCandidates = shuffleWithRng(
			targetPool.filter((e) => e.roast_points === maxPts),
			rng
		);
		const targetEntry = topCandidates[0];
		if (!targetEntry) continue;

		usedPromptIds.add(item.tmpl.id);
		usedTargetSlugs.add(targetEntry.slug);

		selected.push({
			id: item.tmpl.id,
			question: item.tmpl.question,
			hint: item.tmpl.hint,
			eligibleSlugs: item.eligible.map((e) => e.slug),
			targetEntry,
		});
	}

	// Shuffle final round order so non-Ultralight prompt (if included) isn't locked to Round 5.
	return shuffleWithRng(selected, rng);
}

export function computeStreaks(completedDailyDates: string[], todayKey: string): {
	currentStreak: number;
	bestStreak: number;
} {
	const sorted = Array.from(new Set(completedDailyDates)).sort();
	if (sorted.length === 0) {
		return { currentStreak: 0, bestStreak: 0 };
	}

	let bestStreak = 1;
	let run = 1;
	for (let i = 1; i < sorted.length; i += 1) {
		const diff = parseUtcDayNumber(sorted[i]) - parseUtcDayNumber(sorted[i - 1]);
		if (diff === 1) {
			run += 1;
			if (run > bestStreak) bestStreak = run;
		} else if (diff > 1) {
			run = 1;
		}
	}

	const completedSet = new Set(sorted);
	const yesterdayKey = addUtcDays(todayKey, -1);
	let cursor = completedSet.has(todayKey)
		? todayKey
		: completedSet.has(yesterdayKey)
		? yesterdayKey
		: null;

	let currentStreak = 0;
	while (cursor && completedSet.has(cursor)) {
		currentStreak += 1;
		cursor = addUtcDays(cursor, -1);
	}

	return { currentStreak, bestStreak: Math.max(bestStreak, currentStreak) };
}

export function loadTelemetry(todayKey: string): CremalionTelemetry {
	const empty: CremalionTelemetry = {
		completedDailyDates: [],
		currentStreak: 0,
		bestStreak: 0,
		bestScore: 0,
		discoveredSlugs: [],
		dailyRuns: {},
	};

	if (typeof window === 'undefined') return empty;
	try {
		const raw = window.localStorage.getItem(TELEMETRY_STORAGE_KEY);
		if (!raw) return empty;
		const parsed = JSON.parse(raw) as Partial<CremalionTelemetry>;
		const completedDailyDates = Array.isArray(parsed.completedDailyDates)
			? Array.from(new Set(parsed.completedDailyDates.map(String))).sort()
			: [];
		const streaks = computeStreaks(completedDailyDates, todayKey);
		return {
			completedDailyDates,
			currentStreak: streaks.currentStreak,
			bestStreak: Math.max(Number(parsed.bestStreak || 0), streaks.bestStreak),
			bestScore: Math.max(0, Number(parsed.bestScore || 0)),
			discoveredSlugs: Array.isArray(parsed.discoveredSlugs)
				? Array.from(new Set(parsed.discoveredSlugs.map(String)))
				: [],
			dailyRuns:
				parsed.dailyRuns && typeof parsed.dailyRuns === 'object' ? parsed.dailyRuns : {},
		};
	} catch {
		return empty;
	}
}

export function saveTelemetry(next: CremalionTelemetry): void {
	if (typeof window === 'undefined') return;
	try {
		window.localStorage.setItem(TELEMETRY_STORAGE_KEY, JSON.stringify(next));
	} catch {
		// Ignore private browsing / storage quota restrictions.
	}
}

export function formatShareRoastSheet({
	mode,
	dailyNumber,
	totalScore,
	tierEmojis,
	casualMode,
	currentStreak,
	discoveredCount,
	totalSpecimens,
	playUrl,
}: {
	mode: GameMode;
	dailyNumber: number;
	totalScore: number;
	tierEmojis: string[];
	casualMode: boolean;
	currentStreak: number;
	discoveredCount: number;
	totalSpecimens: number;
	playUrl: string;
}): string {
	const header =
		mode === 'daily'
			? `CREMALION Daily #${dailyNumber} · ${totalScore}/500`
			: `CREMALION Endless · ${totalScore}/500`;
	const pips = tierEmojis.join(' ');
	const modeBadge = casualMode ? 'Casual (Zen)' : 'Hardcore (25s)';
	return `${header}\n${pips}\nMode: ${modeBadge} · Streak: ${currentStreak}d · ${discoveredCount}/${totalSpecimens} Discovered\n${playUrl}`;
}

export function isTopTier(tier: RoastTier): boolean {
	return tier === 'Ultralight' || tier === 'Nordic';
}
