import type { RoastTier } from './coffeeMeta';
import type { PoolEntry, PromptDef } from './cremalionMatcher';

export const DAILY_EPOCH_UTC = '2026-12-13';
const TELEMETRY_STORAGE_KEY = 'cremalion-telemetry-v2';
const LEGACY_TELEMETRY_KEY = 'cremalion-telemetry-v1';

export type GameMode = 'daily' | 'endless';
export type DifficultyTier = 'easy' | 'medium' | 'hard';

export interface DifficultyConfig {
	id: DifficultyTier;
	label: string;
	shortLabel: string;
	tierName: string;
	roundSeconds: number;
	description: string;
}

export const DIFFICULTY_CONFIG: Record<DifficultyTier, DifficultyConfig> = {
	easy: {
		id: 'easy',
		label: 'Easy · Cafe',
		shortLabel: 'EASY · CAFE',
		tierName: 'Cafe',
		roundSeconds: 30,
		description: 'Broad coffee origins, brew methods, espresso drinks, and tasting notes.',
	},
	medium: {
		id: 'medium',
		label: 'Medium · Barista',
		shortLabel: 'MEDIUM · BARISTA',
		tierName: 'Barista',
		roundSeconds: 25,
		description: 'Specialty cultivars, chemical compounds, subregions, and fermentation craft.',
	},
	hard: {
		id: 'hard',
		label: 'Hard · Q-Grader',
		shortLabel: 'HARD · Q-GRADER',
		tierName: 'Q-Grader',
		roundSeconds: 20,
		description: 'Attribute-driven botanical and PubChem molecular prompts from the verified archive.',
	},
};

export const DIFFICULTY_ORDER: DifficultyTier[] = ['easy', 'medium', 'hard'];

export interface FlightPrompt extends PromptDef {
	difficulty: DifficultyTier;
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
	difficulty: DifficultyTier;
	dailyNumber: number;
	totalScore: number;
	casualMode: boolean;
	completedAt: string;
	outcomes: StoredRoundOutcome[];
}

export interface DifficultyTelemetry {
	completedDailyDates: string[];
	currentStreak: number;
	bestStreak: number;
	bestScore: number;
}

export interface CremalionTelemetry {
	discoveredSlugs: string[];
	byDifficulty: Record<DifficultyTier, DifficultyTelemetry>;
	dailyRuns: Record<string, StoredDailyRun>;
}

export function getDailyRunKey(dateKey: string, difficulty: DifficultyTier): string {
	return `${dateKey}-${difficulty}`;
}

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
 * Deterministically builds a 5-round flight for a given difficulty and date/mode
 * with zero duplicate prompts and zero duplicate target slugs.
 */
export function buildFlight({
	mode,
	difficulty,
	dateKey,
	entries,
	basePrompts,
	roundCount = 5,
}: {
	mode: GameMode;
	difficulty: DifficultyTier;
	dateKey: string;
	entries: PoolEntry[];
	basePrompts: PromptDef[];
	roundCount?: number;
}): FlightPrompt[] {
	const seed =
		mode === 'daily'
			? hashString32(`cremalion-daily-${dateKey}-${difficulty}`)
			: (Math.floor(Math.random() * 0xffffffff) ^ Date.now()) >>> 0;
	const rng = mulberry32(seed);

	const tierPrompts = basePrompts.filter(
		(bp) => (bp.difficulty || 'medium') === difficulty
	);
	const promptPool = tierPrompts.length >= roundCount ? tierPrompts : basePrompts;

	const viablePrompts = promptPool
		.map((tmpl) => ({
			tmpl,
			eligible: entries.filter((e) => e.prompts.includes(tmpl.id)),
		}))
		.filter((item) => item.eligible.length >= 4);

	const shuffled = shuffleWithRng(viablePrompts, rng);
	const selected: FlightPrompt[] = [];
	const usedPromptIds = new Set<string>();
	const usedTargetSlugs = new Set<string>();

	for (const item of shuffled) {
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
			difficulty: item.tmpl.difficulty || difficulty,
			question: item.tmpl.question,
			hint: item.tmpl.hint,
			eligibleSlugs: item.eligible.map((e) => e.slug),
			targetEntry,
		});
	}

	return selected;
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

function emptyDiffTelemetry(): DifficultyTelemetry {
	return {
		completedDailyDates: [],
		currentStreak: 0,
		bestStreak: 0,
		bestScore: 0,
	};
}

export function createEmptyTelemetry(): CremalionTelemetry {
	return {
		discoveredSlugs: [],
		byDifficulty: {
			easy: emptyDiffTelemetry(),
			medium: emptyDiffTelemetry(),
			hard: emptyDiffTelemetry(),
		},
		dailyRuns: {},
	};
}

export function loadTelemetry(todayKey: string): CremalionTelemetry {
	const empty = createEmptyTelemetry();
	if (typeof window === 'undefined') return empty;

	try {
		const rawV2 = window.localStorage.getItem(TELEMETRY_STORAGE_KEY);
		if (rawV2) {
			const parsed = JSON.parse(rawV2) as Partial<CremalionTelemetry>;
			const byDifficulty: Record<DifficultyTier, DifficultyTelemetry> = {
				easy: emptyDiffTelemetry(),
				medium: emptyDiffTelemetry(),
				hard: emptyDiffTelemetry(),
			};

			for (const diff of DIFFICULTY_ORDER) {
				const rawDiff = parsed.byDifficulty?.[diff];
				const dates = Array.isArray(rawDiff?.completedDailyDates)
					? Array.from(new Set(rawDiff.completedDailyDates.map(String))).sort()
					: [];
				const streaks = computeStreaks(dates, todayKey);
				byDifficulty[diff] = {
					completedDailyDates: dates,
					currentStreak: streaks.currentStreak,
					bestStreak: Math.max(Number(rawDiff?.bestStreak || 0), streaks.bestStreak),
					bestScore: Math.max(0, Number(rawDiff?.bestScore || 0)),
				};
			}

			return {
				discoveredSlugs: Array.isArray(parsed.discoveredSlugs)
					? Array.from(new Set(parsed.discoveredSlugs.map(String)))
					: [],
				byDifficulty,
				dailyRuns:
					parsed.dailyRuns && typeof parsed.dailyRuns === 'object' ? parsed.dailyRuns : {},
			};
		}

		// Graceful migration from v1 telemetry into medium difficulty
		const rawV1 = window.localStorage.getItem(LEGACY_TELEMETRY_KEY);
		if (rawV1) {
			const parsed = JSON.parse(rawV1) as {
				completedDailyDates?: string[];
				bestStreak?: number;
				bestScore?: number;
				discoveredSlugs?: string[];
				dailyRuns?: Record<string, Omit<StoredDailyRun, 'difficulty'>>;
			};
			const medDates = Array.isArray(parsed.completedDailyDates)
				? Array.from(new Set(parsed.completedDailyDates.map(String))).sort()
				: [];
			const streaks = computeStreaks(medDates, todayKey);
			const migratedRuns: Record<string, StoredDailyRun> = {};
			if (parsed.dailyRuns && typeof parsed.dailyRuns === 'object') {
				for (const [k, run] of Object.entries(parsed.dailyRuns)) {
					const runKey = getDailyRunKey(k, 'medium');
					migratedRuns[runKey] = {
						...run,
						difficulty: 'medium',
					};
				}
			}

			return {
				discoveredSlugs: Array.isArray(parsed.discoveredSlugs)
					? Array.from(new Set(parsed.discoveredSlugs.map(String)))
					: [],
				byDifficulty: {
					easy: emptyDiffTelemetry(),
					medium: {
						completedDailyDates: medDates,
						currentStreak: streaks.currentStreak,
						bestStreak: Math.max(Number(parsed.bestStreak || 0), streaks.bestStreak),
						bestScore: Math.max(0, Number(parsed.bestScore || 0)),
					},
					hard: emptyDiffTelemetry(),
				},
				dailyRuns: migratedRuns,
			};
		}

		return empty;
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
	difficulty,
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
	difficulty: DifficultyTier;
	dailyNumber: number;
	totalScore: number;
	tierEmojis: string[];
	casualMode: boolean;
	currentStreak: number;
	discoveredCount: number;
	totalSpecimens: number;
	playUrl: string;
}): string {
	const diffCfg = DIFFICULTY_CONFIG[difficulty];
	const header =
		mode === 'daily'
			? `CREMALION Daily #${dailyNumber} (${diffCfg.label}) · ${totalScore}/500`
			: `CREMALION Endless (${diffCfg.label}) · ${totalScore}/500`;
	const pips = tierEmojis.join(' ');
	const modeBadge = casualMode
		? 'Slow Bar (Untimed)'
		: `Scorch (${diffCfg.roundSeconds}s)`;
	return `${header}\n${pips}\nMode: ${modeBadge} · Streak: ${currentStreak}d · ${discoveredCount}/${totalSpecimens} Discovered\n${playUrl}`;
}

export function isTopTier(tier: RoastTier): boolean {
	return tier === 'Ultralight' || tier === 'Nordic';
}
