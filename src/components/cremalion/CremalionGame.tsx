import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import rawPool from '../../data/cremalion-pool.json';
import {
	getRoastProfileTitle,
	ROAST_TIERS,
	type RoastTier,
} from '../../lib/coffeeMeta';
import {
	buildFlight,
	computeStreaks,
	createEmptyTelemetry,
	DIFFICULTY_CONFIG,
	DIFFICULTY_ORDER,
	formatShareRoastSheet,
	getDailyNumber,
	getDailyRunKey,
	getUtcDateKey,
	loadTelemetry,
	saveTelemetry,
	type CremalionTelemetry,
	type DifficultyTier,
	type FlightPrompt,
	type GameMode,
	type StoredDailyRun,
} from '../../lib/cremalionDaily';
import {
	matchGuessForPrompt,
	type CremalionPoolData,
	type PoolEntry,
} from '../../lib/cremalionMatcher';
import { soundEngine } from '../../lib/soundEngine';
import { withBase } from '../../lib/url';
import { PixelBean } from '../PixelBean';
import { AgtronDial } from './AgtronDial';
import { CremalionMascot, type MascotMood } from './CremalionMascot';
import { CuppingBowlPip } from './CuppingBowlPip';
import {
	getMilestoneWhisper,
	getRoasteryZone,
	RoasteryBackdrop,
	type RoasteryZoneInfo,
	type ZoneImageAsset,
} from './RoasteryBackdrop';

const pool = rawPool as unknown as CremalionPoolData;

const REVEAL_SWEEP_MS = 1100;
const REVEAL_PAUSE_MS = 300;
const REVEAL_TOTAL_MS = REVEAL_SWEEP_MS + REVEAL_PAUSE_MS; // 1.4s kinetic reveal

interface RoundOutcome {
	promptId: string;
	question: string;
	guessText: string;
	entry: PoolEntry | null;
	targetEntry: PoolEntry;
	points: number;
	timedOut?: boolean;
	skipped?: boolean;
}

const FLAVOR_TAGS: Record<RoastTier, string> = {
	'Green Bean': 'Unroasted Seed',
	Coal: 'Diner Default',
	French: '"Too Clever" Trap',
	'Medium-Dark': 'Third-Wave Classic',
	City: 'Specialty Fluent',
	Nordic: 'Deep-Cut Roaster',
	Ultralight: 'One in a Cremalion',
};

const TIER_QUIPS: Record<RoastTier, string> = {
	'Green Bean': 'Pulled raw from the cooling tray. Zero Maillard development.',
	Coal: 'Second crack obliterated the origin. Everybody guesses this first.',
	French: 'The "Too Clever" trap. Glossy oil sheen, predictable cafe-nerd flex.',
	'Medium-Dark': 'Clean third-wave comfort roast with rounded bittersweet body.',
	City: 'Sweet spot clarity. Balanced acidity and distinct origin character.',
	Nordic: 'High-elevation transparency. Delicate aromatics, zero roast mask.',
	Ultralight: 'One in a Cremalion. Rare archival specimen at peak Agtron clarity.',
};

const PIP_COLORS: Record<RoastTier, string> = {
	'Green Bean': '#72875b',
	Coal: '#4f433d',
	French: '#7d3e24',
	'Medium-Dark': '#c2551a',
	City: '#d19926',
	Nordic: '#1f7a6e',
	Ultralight: '#b88628',
};

function getContributeHref(term: string, category?: string, promptId?: string): string {
	const params = new URLSearchParams();
	if (term) params.set('term', term);
	if (category) params.set('category', category);
	if (promptId) params.set('prompt', promptId);
	params.set('tab', 'specimen');
	return withBase(`/contribute/?${params.toString()}`);
}

function getEntryWikiHref(entry: PoolEntry): string {
	return withBase(entry.wikiUrl || entry.url);
}

async function copyTextSafe(text: string): Promise<boolean> {
	try {
		if (navigator.clipboard?.writeText) {
			await navigator.clipboard.writeText(text);
			return true;
		}
	} catch {
		// Fall through to execCommand fallback
	}
	try {
		const el = document.createElement('textarea');
		el.value = text;
		el.setAttribute('readonly', '');
		el.style.position = 'fixed';
		el.style.opacity = '0';
		document.body.appendChild(el);
		el.select();
		const ok = document.execCommand('copy');
		document.body.removeChild(el);
		return ok;
	} catch {
		return false;
	}
}

export function CremalionGame({
	zoneImages,
}: {
	zoneImages?: Partial<Record<1 | 2 | 3 | 4, ZoneImageAsset>>;
} = {}) {
	const entries = pool.entries;
	const basePrompts = pool.prompts;

	const entriesBySlug = useMemo(
		() => new Map<string, PoolEntry>(entries.map((e) => [e.slug, e])),
		[entries]
	);

	const [utcDateKey] = useState(() => getUtcDateKey());
	const dailyNumber = useMemo(() => getDailyNumber(utcDateKey), [utcDateKey]);

	const [difficulty, setDifficulty] = useState<DifficultyTier>('easy');
	const [mode, setMode] = useState<GameMode>('daily');
	const [flight, setFlight] = useState<FlightPrompt[]>(() =>
		buildFlight({
			mode: 'daily',
			difficulty: 'easy',
			dateKey: getUtcDateKey(),
			entries,
			basePrompts,
		})
	);

	const roundSeconds = DIFFICULTY_CONFIG[difficulty].roundSeconds;

	const [roundIndex, setRoundIndex] = useState(0);
	const [input, setInput] = useState('');
	const [muted, setMuted] = useState(false);
	const [slowBarMode, setSlowBarMode] = useState(false); // false = Scorch Timer, true = Slow Bar (Untimed)
	const [timeLeftMs, setTimeLeftMs] = useState(DIFFICULTY_CONFIG.easy.roundSeconds * 1000);
	const [outcomes, setOutcomes] = useState<RoundOutcome[]>([]);
	const [unmatchedTerms, setUnmatchedTerms] = useState<{ term: string; promptId: string }[]>([]);
	const [lastUnrecognized, setLastUnrecognized] = useState<{ term: string; promptId: string } | null>(null);
	const [phase, setPhase] = useState<'input' | 'revealing' | 'revealed'>('input');
	const [revealingOutcome, setRevealingOutcome] = useState<RoundOutcome | null>(null);
	const [activeOutcome, setActiveOutcome] = useState<RoundOutcome | null>(null);
	const [dialPreviewTier, setDialPreviewTier] = useState<RoastTier | null>(null);
	const [tierSlamShakeKey, setTierSlamShakeKey] = useState(0);
	const [tierSlamActive, setTierSlamActive] = useState(false);

	const [telemetry, setTelemetry] = useState<CremalionTelemetry>(() => createEmptyTelemetry());

	const [displayScore, setDisplayScore] = useState(0);
	const [wrongShakeKey, setWrongShakeKey] = useState(0);
	const [wrongFlash, setWrongFlash] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const [ascensionToast, setAscensionToast] = useState<RoasteryZoneInfo | null>(null);
	const [activeWhisper, setActiveWhisper] = useState<string | null>(null);

	const [activeArchiveTab, setActiveArchiveTab] = useState(0);
	const [copiedShare, setCopiedShare] = useState(false);

	const inputRef = useRef<HTMLInputElement>(null);
	const nextBtnRef = useRef<HTMLButtonElement>(null);
	const prevScoreRef = useRef(0);
	const prevFloorRef = useRef(1);
	const prevMilestoneRef = useRef(0);
	const lastScorchSecondRef = useRef<number | null>(null);
	const wrongTimerRef = useRef<number | null>(null);
	const toastTimerRef = useRef<number | null>(null);
	const whisperTimerRef = useRef<number | null>(null);
	const revealTimerRef = useRef<number | null>(null);
	const slamTimerRef = useRef<number | null>(null);
	const recordedRunRef = useRef<string | null>(null);

	const clearRevealTimers = useCallback(() => {
		if (revealTimerRef.current) {
			window.clearTimeout(revealTimerRef.current);
			revealTimerRef.current = null;
		}
		if (slamTimerRef.current) {
			window.clearTimeout(slamTimerRef.current);
			slamTimerRef.current = null;
		}
	}, []);

	const hydrateCompletedDaily = useCallback(
		(storedRun: StoredDailyRun, dailyFlight: FlightPrompt[]) => {
			clearRevealTimers();
			const restoredOutcomes: RoundOutcome[] = storedRun.outcomes.map((so, idx) => {
				const fallbackTarget = dailyFlight[idx]?.targetEntry || entries[0];
				return {
					promptId: so.promptId,
					question: so.question,
					guessText: so.guessText,
					entry: so.entrySlug ? entriesBySlug.get(so.entrySlug) || null : null,
					targetEntry: (so.targetSlug && entriesBySlug.get(so.targetSlug)) || fallbackTarget,
					points: so.points,
					timedOut: so.timedOut,
					skipped: so.skipped,
				};
			});
			prevScoreRef.current = storedRun.totalScore;
			setDisplayScore(storedRun.totalScore);
			setSlowBarMode(storedRun.casualMode);
			setOutcomes(restoredOutcomes);
			setRoundIndex(0);
			setRevealingOutcome(null);
			setActiveOutcome(null);
			setPhase('input');
			setActiveArchiveTab(0);
			recordedRunRef.current = `daily-${storedRun.dateKey}-${storedRun.difficulty}`;
		},
		[entries, entriesBySlug, clearRevealTimers]
	);

	// Hydrate persisted mute state, daily telemetry, and any completed daily run on mount.
	useEffect(() => {
		setMuted(soundEngine.isMuted());
		const loaded = loadTelemetry(utcDateKey);
		setTelemetry(loaded);
		const runKey = getDailyRunKey(utcDateKey, 'easy');
		const existingDaily = loaded.dailyRuns[runKey];
		if (existingDaily && existingDaily.outcomes.length === 5) {
			const dailyFlight = buildFlight({
				mode: 'daily',
				difficulty: 'easy',
				dateKey: utcDateKey,
				entries,
				basePrompts,
			});
			setFlight(dailyFlight);
			hydrateCompletedDaily(existingDaily, dailyFlight);
		}

		return () => {
			if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
			if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
			if (whisperTimerRef.current) window.clearTimeout(whisperTimerRef.current);
			clearRevealTimers();
		};
	}, [utcDateKey, entries, basePrompts, hydrateCompletedDaily, clearRevealTimers]);

	const isFinished = outcomes.length === flight.length && phase === 'input';
	const currentPrompt = flight[roundIndex];
	const currentDiffTelemetry = telemetry.byDifficulty[difficulty];
	const dailyCompletedForDifficulty = (diff: DifficultyTier) =>
		Boolean(telemetry.dailyRuns[getDailyRunKey(utcDateKey, diff)]);

	const totalScore = useMemo(
		() => outcomes.reduce((sum, item) => sum + item.points, 0),
		[outcomes]
	);

	const activeZone = useMemo(() => getRoasteryZone(totalScore), [totalScore]);

	// Persist completed run telemetry per difficulty.
	useEffect(() => {
		if (!isFinished || outcomes.length !== flight.length) return;
		const runSignature =
			mode === 'daily'
				? `daily-${utcDateKey}-${difficulty}`
				: `endless-${difficulty}-${outcomes.map((o) => `${o.promptId}:${o.entry?.slug || 'x'}`).join('|')}`;
		if (recordedRunRef.current === runSignature) return;
		recordedRunRef.current = runSignature;

		setTelemetry((prev) => {
			const newlyMatchedSlugs = outcomes
				.map((o) => o.entry?.slug)
				.filter((s): s is string => Boolean(s));
			const discoveredSlugs = Array.from(
				new Set([...prev.discoveredSlugs, ...newlyMatchedSlugs])
			);

			const prevDiff = prev.byDifficulty[difficulty];
			const bestScore = Math.max(prevDiff.bestScore, totalScore);
			let completedDailyDates = prevDiff.completedDailyDates;
			let dailyRuns = prev.dailyRuns;

			if (mode === 'daily') {
				completedDailyDates = Array.from(
					new Set([...prevDiff.completedDailyDates, utcDateKey])
				).sort();
				const runKey = getDailyRunKey(utcDateKey, difficulty);
				dailyRuns = {
					...prev.dailyRuns,
					[runKey]: {
						dateKey: utcDateKey,
						difficulty,
						dailyNumber,
						totalScore,
						casualMode: slowBarMode,
						completedAt: new Date().toISOString(),
						outcomes: outcomes.map((o) => ({
							promptId: o.promptId,
							question: o.question,
							guessText: o.guessText,
							entrySlug: o.entry?.slug || null,
							targetSlug: o.targetEntry.slug,
							points: o.points,
							timedOut: o.timedOut,
							skipped: o.skipped,
						})),
					},
				};
			}

			const streaks = computeStreaks(completedDailyDates, utcDateKey);
			const next: CremalionTelemetry = {
				discoveredSlugs,
				byDifficulty: {
					...prev.byDifficulty,
					[difficulty]: {
						completedDailyDates,
						currentStreak: streaks.currentStreak,
						bestStreak: Math.max(prevDiff.bestStreak, streaks.bestStreak),
						bestScore,
					},
				},
				dailyRuns,
			};
			saveTelemetry(next);
			return next;
		});
	}, [isFinished, outcomes, flight.length, mode, difficulty, utcDateKey, dailyNumber, totalScore, slowBarMode]);

	// Animated score odometer
	useEffect(() => {
		const start = prevScoreRef.current;
		const end = totalScore;
		if (start === end) return;

		const duration = 620;
		const startTime = performance.now();
		let frameId = 0;

		const tick = (now: number) => {
			const t = Math.min(1, (now - startTime) / duration);
			const eased = 1 - Math.pow(1 - t, 3);
			setDisplayScore(Math.round(start + (end - start) * eased));
			if (t < 1) {
				frameId = window.requestAnimationFrame(tick);
			} else {
				prevScoreRef.current = end;
			}
		};

		frameId = window.requestAnimationFrame(tick);
		return () => window.cancelAnimationFrame(frameId);
	}, [totalScore]);

	// Zone ascension toast
	useEffect(() => {
		if (activeZone.floor > prevFloorRef.current) {
			setAscensionToast(activeZone);
			if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
			toastTimerRef.current = window.setTimeout(() => {
				setAscensionToast(null);
			}, 2800);
		}
		prevFloorRef.current = activeZone.floor;
	}, [activeZone]);

	// Atmospheric milestone whispers at 100, 225, 350, 425
	useEffect(() => {
		const milestone = getMilestoneWhisper(totalScore);
		if (milestone && milestone.threshold > prevMilestoneRef.current) {
			prevMilestoneRef.current = milestone.threshold;
			setActiveWhisper(milestone.text);
			if (whisperTimerRef.current) window.clearTimeout(whisperTimerRef.current);
			whisperTimerRef.current = window.setTimeout(() => {
				setActiveWhisper(null);
			}, 4800);
		}
	}, [totalScore]);

	// Physical Scorch countdown timer
	useEffect(() => {
		if (phase !== 'input' || isFinished || slowBarMode) return;

		let lastTick = performance.now();
		const id = window.setInterval(() => {
			const now = performance.now();
			const delta = now - lastTick;
			lastTick = now;

			setTimeLeftMs((prev) => {
				const next = prev - delta;
				return next <= 0 ? 0 : next;
			});
		}, 80);

		return () => window.clearInterval(id);
	}, [phase, isFinished, slowBarMode, roundIndex, difficulty]);

	// Final 6s scorch crack ticks
	useEffect(() => {
		if (phase !== 'input' || isFinished || slowBarMode) {
			lastScorchSecondRef.current = null;
			return;
		}
		if (timeLeftMs > 0 && timeLeftMs <= 6000) {
			const sec = Math.ceil(timeLeftMs / 1000);
			if (lastScorchSecondRef.current !== sec) {
				lastScorchSecondRef.current = sec;
				soundEngine.playScorchTick(sec);
			}
		} else {
			lastScorchSecondRef.current = null;
		}
	}, [timeLeftMs, phase, isFinished, slowBarMode]);

	// Timeout -> Green Bean (0 pts)
	useEffect(() => {
		if (timeLeftMs === 0 && phase === 'input' && !isFinished && !slowBarMode && currentPrompt) {
			const timeoutOutcome: RoundOutcome = {
				promptId: currentPrompt.id,
				question: currentPrompt.question,
				guessText: '(Time Expired)',
				entry: null,
				targetEntry: currentPrompt.targetEntry,
				points: 0,
				timedOut: true,
			};
			soundEngine.playTierSlam('Green Bean');
			setErrorMsg(null);
			setLastUnrecognized(null);
			setDialPreviewTier(null);
			setRevealingOutcome(null);
			setActiveOutcome(timeoutOutcome);
			setOutcomes((prev) => [...prev, timeoutOutcome]);
			setPhase('revealed');
		}
	}, [timeLeftMs, phase, isFinished, slowBarMode, currentPrompt]);

	const handleNextPrompt = useCallback(() => {
		soundEngine.playKeyTick();
		clearRevealTimers();
		setRevealingOutcome(null);
		setActiveOutcome(null);
		setErrorMsg(null);
		setLastUnrecognized(null);
		setWrongFlash(false);
		setTierSlamActive(false);
		setDialPreviewTier(null);
		setInput('');
		setTimeLeftMs(roundSeconds * 1000);
		lastScorchSecondRef.current = null;
		setPhase('input');

		if (roundIndex + 1 >= flight.length) {
			soundEngine.playVictoryFanfare();
			setActiveArchiveTab(0);
		} else {
			setRoundIndex((i) => i + 1);
			window.setTimeout(() => inputRef.current?.focus(), 30);
		}
	}, [roundIndex, flight.length, roundSeconds, clearRevealTimers]);

	// Keyboard UX: Enter advances from revealed state
	useEffect(() => {
		if (phase === 'revealed') {
			window.setTimeout(() => nextBtnRef.current?.focus(), 40);
		}
		const onKeyDown = (event: KeyboardEvent) => {
			if (phase === 'revealed' && event.key === 'Enter') {
				const activeTag = document.activeElement?.tagName.toLowerCase();
				if (activeTag === 'a' || activeTag === 'button') return;
				event.preventDefault();
				handleNextPrompt();
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [phase, handleNextPrompt]);

	const revealedTier: RoastTier | null = useMemo(() => {
		if (phase === 'revealed' && activeOutcome) {
			return activeOutcome.entry ? activeOutcome.entry.roast_tier : 'Green Bean';
		}
		return null;
	}, [phase, activeOutcome]);

	const mascotMood: MascotMood = useMemo(() => {
		if (phase === 'revealing') return 'typing';
		if (phase === 'revealed' && revealedTier) {
			if (revealedTier === 'Green Bean' || revealedTier === 'Coal' || revealedTier === 'French') {
				return 'wrong';
			}
			return 'leap';
		}
		if (wrongFlash) return 'wrong';
		if (phase === 'input' && input.trim().length > 0) return 'typing';
		return 'idle';
	}, [phase, revealedTier, wrongFlash, input]);

	const mascotTier: RoastTier = useMemo(() => {
		if (phase === 'revealed' && revealedTier) return revealedTier;
		if (isFinished) return getRoastProfileTitle(totalScore).tier;
		return 'Medium-Dark';
	}, [phase, revealedTier, isFinished, totalScore]);

	const toggleMute = () => {
		const next = !muted;
		soundEngine.setMuted(next);
		setMuted(next);
		if (!next) soundEngine.playKeyTick();
	};

	const recordMatchedDiscovery = (slug: string) => {
		setTelemetry((prev) => {
			if (prev.discoveredSlugs.includes(slug)) return prev;
			const next: CremalionTelemetry = {
				...prev,
				discoveredSlugs: [...prev.discoveredSlugs, slug],
			};
			saveTelemetry(next);
			return next;
		});
	};

	const startFlight = (nextMode: GameMode, nextDiff: DifficultyTier) => {
		soundEngine.playKeyTick();
		clearRevealTimers();
		recordedRunRef.current = null;
		setMode(nextMode);
		setDifficulty(nextDiff);
		setCopiedShare(false);
		setErrorMsg(null);
		setLastUnrecognized(null);
		setWrongFlash(false);
		setTierSlamActive(false);
		setDialPreviewTier(null);
		setInput('');
		setTimeLeftMs(DIFFICULTY_CONFIG[nextDiff].roundSeconds * 1000);
		lastScorchSecondRef.current = null;

		const nextFlight = buildFlight({
			mode: nextMode,
			difficulty: nextDiff,
			dateKey: utcDateKey,
			entries,
			basePrompts,
		});
		setFlight(nextFlight);

		if (nextMode === 'daily') {
			const existingDaily = telemetry.dailyRuns[getDailyRunKey(utcDateKey, nextDiff)];
			if (existingDaily && existingDaily.outcomes.length === nextFlight.length) {
				hydrateCompletedDaily(existingDaily, nextFlight);
				return;
			}
		}

		prevScoreRef.current = 0;
		prevFloorRef.current = 1;
		prevMilestoneRef.current = 0;
		setDisplayScore(0);
		setAscensionToast(null);
		setActiveWhisper(null);
		setRoundIndex(0);
		setOutcomes([]);
		setUnmatchedTerms([]);
		setRevealingOutcome(null);
		setActiveOutcome(null);
		setPhase('input');
		window.setTimeout(() => inputRef.current?.focus(), 30);
	};

	const handleFormSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (!currentPrompt || phase !== 'input' || isFinished) return;

		const trimmed = input.trim();
		if (!trimmed) return;

		const eligibleSlugs = new Set(currentPrompt.eligibleSlugs);
		const usedSlugs = new Set(
			outcomes.map((o) => o.entry?.slug).filter((s): s is string => Boolean(s))
		);
		const match = matchGuessForPrompt(trimmed, currentPrompt.id, entries, {
			eligibleSlugs,
			usedSlugs,
		});

		if (match.status === 'matched') {
			const pendingOutcome: RoundOutcome = {
				promptId: currentPrompt.id,
				question: currentPrompt.question,
				guessText: trimmed,
				entry: match.entry,
				targetEntry: currentPrompt.targetEntry,
				points: match.entry.roast_points,
			};

			// Instant Freeze (<1ms) + 1.4s Kinetic Roast-Curve Reveal
			clearRevealTimers();
			setErrorMsg(null);
			setLastUnrecognized(null);
			setWrongFlash(false);
			setDialPreviewTier(null);
			setRevealingOutcome(pendingOutcome);
			setPhase('revealing');
			soundEngine.playRoastScan(match.entry.roast_tier);

			revealTimerRef.current = window.setTimeout(() => {
				const tier = match.entry.roast_tier;
				soundEngine.playTierSlam(tier);
				recordMatchedDiscovery(match.entry.slug);
				setRevealingOutcome(null);
				setActiveOutcome(pendingOutcome);
				setOutcomes((prev) => [...prev, pendingOutcome]);
				setPhase('revealed');

				if (tier === 'Nordic' || tier === 'Ultralight') {
					setTierSlamShakeKey((k) => k + 1);
					setTierSlamActive(true);
					slamTimerRef.current = window.setTimeout(() => setTierSlamActive(false), 520);
				}
			}, REVEAL_TOTAL_MS);
			return;
		}

		// Smart 3-Way Rejection Feedback (timer stays running!)
		soundEngine.playMissBlip();
		setWrongShakeKey((k) => k + 1);
		setWrongFlash(true);
		if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
		wrongTimerRef.current = window.setTimeout(() => setWrongFlash(false), 900);

		if (match.status === 'already_used') {
			setErrorMsg('Already cupped in this run. Try another.');
			setLastUnrecognized(null);
		} else if (match.status === 'wrong_prompt') {
			setErrorMsg(
				`${match.entry.title} is in the archive, but it does not match this prompt's filter. Try again!`
			);
			setLastUnrecognized(null);
		} else {
			setErrorMsg("Not in today's archive yet. Keep typing or pitch it after the run.");
			setLastUnrecognized({ term: trimmed, promptId: currentPrompt.id });
			setUnmatchedTerms((prev) =>
				prev.some((x) => x.term.toLowerCase() === trimmed.toLowerCase())
					? prev
					: [...prev, { term: trimmed, promptId: currentPrompt.id }]
			);
		}
		setInput('');
		inputRef.current?.focus();
	};

	const handleSkipRound = () => {
		if (!currentPrompt || phase !== 'input' || isFinished) return;
		clearRevealTimers();
		const outcome: RoundOutcome = {
			promptId: currentPrompt.id,
			question: currentPrompt.question,
			guessText: '(Skipped)',
			entry: null,
			targetEntry: currentPrompt.targetEntry,
			points: 0,
			skipped: true,
		};
		soundEngine.playTierSlam('Green Bean');
		setErrorMsg(null);
		setLastUnrecognized(null);
		setDialPreviewTier(null);
		setRevealingOutcome(null);
		setActiveOutcome(outcome);
		setOutcomes((prev) => [...prev, outcome]);
		setPhase('revealed');
	};

	const shareSheetText = useMemo(() => {
		const tierEmojis = outcomes.map((o) =>
			o.entry ? ROAST_TIERS[o.entry.roast_tier].emoji : ROAST_TIERS['Green Bean'].emoji
		);
		const playUrl =
			typeof window !== 'undefined'
				? `${window.location.origin}${withBase('/play/')}`
				: withBase('/play/');
		return formatShareRoastSheet({
			mode,
			difficulty,
			dailyNumber,
			totalScore,
			tierEmojis,
			casualMode: slowBarMode,
			currentStreak: currentDiffTelemetry.currentStreak,
			discoveredCount: telemetry.discoveredSlugs.length,
			totalSpecimens: entries.length,
			playUrl,
		});
	}, [
		outcomes,
		mode,
		difficulty,
		dailyNumber,
		totalScore,
		slowBarMode,
		currentDiffTelemetry.currentStreak,
		telemetry.discoveredSlugs.length,
		entries.length,
	]);

	const copyShareSheet = async () => {
		soundEngine.playKeyTick();
		const ok = await copyTextSafe(shareSheetText);
		if (ok) {
			setCopiedShare(true);
			window.setTimeout(() => setCopiedShare(false), 2400);
		}
	};

	const profile = getRoastProfileTitle(totalScore);
	const timerPercent = Math.max(0, Math.min(100, (timeLeftMs / (roundSeconds * 1000)) * 100));
	const selectedArchiveOutcome = outcomes[activeArchiveTab] || outcomes[0];

	const selectedArchiveAnswers = useMemo(() => {
		if (!selectedArchiveOutcome) return [];
		const matchedPrompt = flight.find((f) => f.id === selectedArchiveOutcome.promptId);
		const eligibleSet = matchedPrompt ? new Set(matchedPrompt.eligibleSlugs) : null;
		return entries
			.filter((e) =>
				eligibleSet ? eligibleSet.has(e.slug) : e.prompts.includes(selectedArchiveOutcome.promptId)
			)
			.sort((a, b) => b.roast_points - a.roast_points);
	}, [entries, flight, selectedArchiveOutcome]);

	const missedRareGems = useMemo(() => {
		if (!selectedArchiveOutcome) return [];
		const pickedSlug = selectedArchiveOutcome.entry?.slug;
		return selectedArchiveAnswers
			.filter(
				(e) =>
					e.slug !== pickedSlug &&
					(e.roast_tier === 'Ultralight' || e.roast_tier === 'Nordic')
			)
			.slice(0, 3);
	}, [selectedArchiveAnswers, selectedArchiveOutcome]);

	const activeDialTier: RoastTier | null =
		phase === 'revealing' && revealingOutcome?.entry
			? revealingOutcome.entry.roast_tier
			: phase === 'revealed'
			? revealedTier
			: null;

	const latestUnmatched = unmatchedTerms[unmatchedTerms.length - 1];
	const contributeSummaryHref = latestUnmatched
		? getContributeHref(latestUnmatched.term, undefined, latestUnmatched.promptId)
		: withBase('/contribute/?tab=specimen');

	const diffCfg = DIFFICULTY_CONFIG[difficulty];

	return (
		<div className="cremalion-stage not-content">
			<RoasteryBackdrop score={totalScore} whisper={activeWhisper} zoneImages={zoneImages} />

			<div className="rc-foreground">
				{/* Whisper-Minimal Corner HUD Plates: leaves upper & middle 80%+ completely open */}
				<header className="rc-top-corners" aria-label="Game corner telemetry">
					<div className="rc-corner-plate">
						<a href={withBase('/')} className="rc-back-link">
							← ARCHIVE
						</a>
						<span className="rc-wordmark">CREMALION</span>
						<span className="rc-mode-pill" data-testid="cremalion-mode-pill">
							{mode === 'daily' ? `DAILY #${dailyNumber}` : 'ENDLESS'} · {diffCfg.shortLabel}
						</span>
					</div>

					<div className="rc-telemetry-group">
						<div className="rc-score-readout" data-testid="cremalion-score">
							<span>{displayScore}</span>
							<span className="rc-score-denom">/ 500</span>
						</div>

						<div className="rc-zone-tag" data-testid="roastery-zone-pill">
							{activeZone.pillLabel}
						</div>

						<button
							type="button"
							className="rc-icon-btn"
							onClick={toggleMute}
							aria-pressed={muted}
							aria-label={muted ? 'Unmute 8-bit audio' : 'Mute 8-bit audio'}
							title={muted ? 'Unmute audio' : 'Mute audio'}
							data-testid="cremalion-mute-btn"
						>
							{muted ? (
								<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
									<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
									<line x1="23" y1="9" x2="17" y2="15" />
									<line x1="17" y1="9" x2="23" y2="15" />
								</svg>
							) : (
								<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
									<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
									<path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
									<path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
								</svg>
							)}
						</button>
					</div>
				</header>

				{!isFinished && ascensionToast && (
					<div className="rc-ascension-ticket" role="status">
						<span>ASCENDED TO {ascensionToast.pillLabel.toUpperCase()}</span>
						<span style={{ color: '#e2be76' }}>[{ascensionToast.agtronNote}]</span>
					</div>
				)}

				{!isFinished && currentPrompt ? (
					/* Open Upper/Middle Artwork Stage + Lower-Third Tactile Cupping Console */
					<main className="rc-open-stage">
						<div className="rc-console-dock">
							<div className="rc-mascot-perch">
								<CremalionMascot mood={mascotMood} tier={mascotTier} size={96} />
							</div>

							<section
								key={`slam-${tierSlamShakeKey}`}
								className={`rc-console ${tierSlamActive ? 'cr-slam-shake' : ''}`}
								aria-live="polite"
							>
								{/* Brass Ledge: 5 Physical Cupping Bowls + Difficulty Tabs + Mode/Timer Controls */}
								<div className="rc-console-ledge">
									<div className="rc-bowls-rack" aria-label="Cupping bowl round progress">
										{flight.map((p, idx) => {
											const done = outcomes[idx];
											const isCurrent = idx === roundIndex && phase !== 'revealed';
											const tooltip = done?.entry
												? `${done.entry.title} (${done.entry.roast_tier}, +${done.points} pts)`
												: done
												? `${done.guessText} (Green Bean, +0 pts)`
												: p.question;

											return (
												<CuppingBowlPip
													key={`${p.id}-${idx}`}
													roundNumber={idx + 1}
													isCurrent={isCurrent}
													tier={done?.entry ? done.entry.roast_tier : null}
													missed={Boolean(done && !done.entry)}
													tooltip={tooltip}
												/>
											);
										})}
									</div>

									<div className="rc-difficulty-tabs" role="tablist" aria-label="Difficulty selector">
										{DIFFICULTY_ORDER.map((diffKey) => {
											const cfg = DIFFICULTY_CONFIG[diffKey];
											const isSelected = difficulty === diffKey;
											const completed = dailyCompletedForDifficulty(diffKey);
											return (
												<button
													key={diffKey}
													type="button"
													role="tab"
													aria-selected={isSelected}
													className={`rc-diff-btn ${isSelected ? 'rc-diff-btn--active' : ''}`}
													onClick={() => startFlight(mode, diffKey)}
													data-testid={`diff-${diffKey}-btn`}
													title={`${cfg.label} (${cfg.roundSeconds}s)`}
												>
													{cfg.label}
													{completed ? ' ✓' : ''}
												</button>
											);
										})}
									</div>

									<div className="rc-console-controls">
										<div className="rc-mode-switch" role="group" aria-label="Game mode selector">
											<button
												type="button"
												className={`rc-mode-btn ${mode === 'daily' ? 'rc-mode-btn--active' : ''}`}
												onClick={() => startFlight('daily', difficulty)}
												data-testid="mode-daily-btn"
											>
												DAILY #{dailyNumber}{dailyCompletedForDifficulty(difficulty) ? ' ✓' : ''}
											</button>
											<button
												type="button"
												className={`rc-mode-btn ${mode === 'endless' ? 'rc-mode-btn--active' : ''}`}
												onClick={() => startFlight('endless', difficulty)}
												data-testid="mode-endless-btn"
											>
												ENDLESS
											</button>
										</div>

										<span className="rc-sample-counter">
											{roundIndex + 1}/{flight.length}
										</span>

										<span className="rc-discovery-mini" title="Unique specimens unlocked across runs">
											{telemetry.discoveredSlugs.length}/{entries.length}
										</span>

										<button
											type="button"
											className={`rc-zen-btn ${slowBarMode ? 'rc-zen-btn--active' : ''}`}
											onClick={() => {
												soundEngine.playKeyTick();
												setSlowBarMode((z) => !z);
											}}
											aria-pressed={slowBarMode}
											title={`Toggle Slow Bar (Untimed) vs Scorch Timer (${roundSeconds}s)`}
											data-testid="zen-mode-btn"
										>
											{slowBarMode ? 'SLOW BAR · UNTIMED' : `SCORCH · ${roundSeconds}s`}
										</button>
									</div>
								</div>

								{/* Lower Console Deck: Sweeping Agtron Spectrometer Dial + Prompt/Reveal */}
								<div className="rc-console-deck">
									<AgtronDial
										activeTier={activeDialTier}
										previewTier={dialPreviewTier}
										sweeping={phase === 'revealing'}
										onPreviewTier={setDialPreviewTier}
									/>

									{phase === 'input' ? (
										<div key={wrongShakeKey} className={`rc-prompt-deck ${wrongFlash ? 'cr-shake' : ''}`}>
											<h1 className="rc-prompt-headline">{currentPrompt.question}</h1>
											<p className="rc-prompt-sub">{currentPrompt.hint}</p>

											<form onSubmit={handleFormSubmit} className="rc-input-shell">
												<div className="rc-input-row">
													<input
														ref={inputRef}
														type="text"
														className="rc-input"
														value={input}
														placeholder="Type blind specimen name..."
														aria-label="Type your specialty coffee answer"
														autoComplete="off"
														autoCorrect="off"
														spellCheck={false}
														autoFocus
														onChange={(e) => {
															soundEngine.playKeyTick();
															setInput(e.target.value);
															if (errorMsg) setErrorMsg(null);
														}}
														onKeyDown={(e) => {
															if (e.key === 'Escape') {
																e.preventDefault();
																setInput('');
																setErrorMsg(null);
																setLastUnrecognized(null);
															}
														}}
													/>
													<button
														type="submit"
														className="rc-submit-btn"
														aria-label="Submit answer"
													>
														PULL →
													</button>
												</div>
												<div className="rc-timer-track" aria-hidden="true">
													<div
														className={`rc-timer-fill ${
															slowBarMode
																? 'rc-timer-fill--zen'
																: timeLeftMs <= 6000
																? 'rc-timer-fill--urgent'
																: ''
														}`}
														style={{ width: `${slowBarMode ? 100 : timerPercent}%` }}
													/>
												</div>
											</form>

											<div className="rc-subrow">
												{errorMsg ? (
													<span className="rc-error-text" role="alert">
														{errorMsg}
													</span>
												) : (
													<span className="rc-timer-text">
														{slowBarMode
															? 'Slow Bar mode · untimed cupping (Esc clears)'
															: `${(timeLeftMs / 1000).toFixed(1)}s remaining · Esc clears`}
													</span>
												)}
												<button
													type="button"
													className="rc-skip-btn"
													onClick={handleSkipRound}
												>
													SKIP SAMPLE
												</button>
											</div>

											{lastUnrecognized && (
												<div className="rc-trapdoor-inline" data-testid="play-contribute-trapdoor">
													<a
														href={getContributeHref(
															lastUnrecognized.term,
															undefined,
															lastUnrecognized.promptId
														)}
														target="_blank"
														rel="noopener noreferrer"
														className="rc-contribute-link"
													>
														Pitch &ldquo;{lastUnrecognized.term}&rdquo; with a primary source →
													</a>
												</div>
											)}
										</div>
									) : phase === 'revealing' && revealingOutcome ? (
										<div className="rc-prompt-deck rc-revealing-deck" data-testid="kinetic-reveal-sweep">
											<div className="rc-reveal-top">
												<span className="rc-roast-stamp rc-roast-stamp--scanning">
													CALIBRATING DRUM CURVE...
												</span>
												<span className="rc-flavor-chip">TIMER FROZEN</span>
											</div>
											<h2 className="rc-reveal-title">{revealingOutcome.entry?.title || revealingOutcome.guessText}</h2>
											<p className="rc-reveal-summary">
												Sweeping Agtron NIR spectrometer across the roast curve...
											</p>
										</div>
									) : (
										activeOutcome &&
										revealedTier && (
											<div className="rc-prompt-deck rc-revealed-card" data-testid="round-reveal-card">
												<div className="rc-reveal-top">
													<span
														className={`rc-roast-stamp rc-roast-stamp--${ROAST_TIERS[revealedTier].slug}`}
														data-testid="reveal-tier-stamp"
													>
														{revealedTier}
													</span>
													<span className="rc-flavor-chip">{FLAVOR_TAGS[revealedTier]}</span>
													<span className="rc-flavor-chip">{ROAST_TIERS[revealedTier].agtron}</span>
													<span className="rc-pts-badge">+{activeOutcome.points} PTS</span>
												</div>

												<div className="rc-reveal-body">
													<div className="rc-reveal-sprite-box">
														<PixelBean tier={revealedTier} size={56} />
													</div>
													<div className="rc-reveal-info">
														{activeOutcome.entry ? (
															<>
																<h2 className="rc-reveal-title">
																	{activeOutcome.entry.hasWikiPage ? (
																		<a
																			href={getEntryWikiHref(activeOutcome.entry)}
																			target="_blank"
																			rel="noopener noreferrer"
																		>
																			{activeOutcome.entry.title} ↗
																		</a>
																	) : (
																		<span>{activeOutcome.entry.title}</span>
																	)}
																</h2>
																<p className="rc-reveal-quip">{TIER_QUIPS[revealedTier]}</p>
																<p className="rc-reveal-summary">{activeOutcome.entry.summary}</p>
																<div className="rc-reveal-links">
																	{activeOutcome.entry.hasWikiPage ? (
																		<a
																			href={getEntryWikiHref(activeOutcome.entry)}
																			target="_blank"
																			rel="noopener noreferrer"
																			className="rc-spec-pill rc-spec-pill--wiki"
																		>
																			Read Deep-Cited Entry →
																		</a>
																	) : (
																		<a
																			href={getContributeHref(
																				activeOutcome.entry.title,
																				activeOutcome.entry.category,
																				activeOutcome.promptId
																			)}
																			target="_blank"
																			rel="noopener noreferrer"
																			className="rc-spec-pill rc-spec-pill--contrib"
																			data-testid="reveal-play-to-build"
																		>
																			Undocumented Specimen · Help build the {activeOutcome.entry.title} page →
																		</a>
																	)}
																</div>
															</>
														) : (
															<>
																<h2 className="rc-reveal-title">
																	{activeOutcome.timedOut ? 'Charge Dropped Cold (Timeout)' : 'Sample Skipped'}
																</h2>
																<p className="rc-reveal-quip">{TIER_QUIPS['Green Bean']}</p>
																<p className="rc-reveal-summary">
																	Top Nordic and Ultralight targets unlock on your Post-Game Cupping Sheet.
																</p>
															</>
														)}
													</div>

													<button
														ref={nextBtnRef}
														type="button"
														className="pixel-btn"
														onClick={handleNextPrompt}
														data-testid="next-sample-btn"
													>
														{roundIndex + 1 >= flight.length
															? 'OPEN CUPPING LEDGER →'
															: 'NEXT SAMPLE →'}
													</button>
												</div>
											</div>
										)
									)}
								</div>
							</section>
						</div>
					</main>
				) : (
					/* Archival Newsprint Cupping Ledger (Post-Run Recap — zero blur/gradients) */
					<main style={{ margin: 'auto 0', width: '100%' }}>
						<section className="rc-recap-wrap" aria-label="Post-Game Cupping Ledger">
							<div className="rc-recap-head">
								<div>
									<div className="rc-recap-eyebrow">
										{mode === 'daily'
											? `DAILY ROAST #${dailyNumber} (${utcDateKey} UTC)`
											: 'ENDLESS ARCHIVE PRACTICE'}{' '}
										· {diffCfg.label.toUpperCase()} · {slowBarMode ? 'SLOW BAR (UNTIMED)' : `SCORCH (${roundSeconds}s)`} · {activeZone.pillLabel.toUpperCase()}
									</div>
									<h1 className="rc-recap-rank">{profile.title}</h1>
									<div className="rc-recap-score">
										{totalScore} <span>/ 500 PTS</span>
									</div>
									<p className="rc-recap-note">{profile.note}</p>

									<div className="rc-recap-bowls" aria-label="5-round cupping summary">
										{outcomes.map((o, idx) => (
											<span key={`${o.promptId}-${idx}`} className="rc-recap-bowl-chip">
												<CuppingBowlPip
													roundNumber={idx + 1}
													isCurrent={false}
													tier={o.entry ? o.entry.roast_tier : null}
													missed={!o.entry}
													tooltip={o.entry ? o.entry.title : o.guessText}
												/>
												<span>R{idx + 1}: +{o.points}</span>
											</span>
										))}
									</div>
								</div>

								<div className="rc-recap-side">
									<div className="rc-recap-sprites">
										<CremalionMascot mood="leap" tier={profile.tier} size={82} />
										<PixelBean tier={profile.tier} size={44} />
									</div>
									<div className="rc-recap-actions">
										<button
											type="button"
											className="pixel-btn pixel-btn--teal"
											onClick={copyShareSheet}
											data-testid="copy-roast-sheet-btn"
										>
											{copiedShare ? 'COPIED ROAST SHEET ✓' : 'COPY ROAST SHEET'}
										</button>
										<button
											type="button"
											className="pixel-btn pixel-btn--secondary"
											onClick={() => startFlight('endless', difficulty)}
											data-testid="play-endless-btn"
										>
											{mode === 'daily' ? 'PRACTICE ENDLESS →' : 'PULL NEW FLIGHT'}
										</button>
										{mode === 'endless' && (
											<button
												type="button"
												className="pixel-btn pixel-btn--secondary"
												onClick={() => startFlight('daily', difficulty)}
											>
												{dailyCompletedForDifficulty(difficulty)
													? `VIEW DAILY #${dailyNumber}`
													: `PLAY DAILY #${dailyNumber}`}
											</button>
										)}
									</div>
								</div>
							</div>

							{/* Difficulty Switcher on Recap so players can jump right into the other 2 daily roasts */}
							<div className="rc-recap-diff-bar" role="group" aria-label="Switch difficulty roast">
								<span className="rc-recap-diff-bar__label">DAILY ROAST TIERS:</span>
								{DIFFICULTY_ORDER.map((diffKey) => {
									const cfg = DIFFICULTY_CONFIG[diffKey];
									const isCurrent = difficulty === diffKey;
									const done = dailyCompletedForDifficulty(diffKey);
									return (
										<button
											key={diffKey}
											type="button"
											className={`rc-recap-diff-btn ${isCurrent ? 'rc-recap-diff-btn--active' : ''}`}
											onClick={() => startFlight('daily', diffKey)}
											data-testid={`recap-diff-${diffKey}-btn`}
										>
											{cfg.label}
											{done ? ' ✓' : ' →'}
										</button>
									);
								})}
							</div>

							{/* Persistent Telemetry Strip */}
							<div className="rc-telemetry-strip" aria-label="Player archive telemetry">
								<div className="rc-telemetry-stat">
									<span className="rc-telemetry-stat__k">{diffCfg.tierName.toUpperCase()} STREAK</span>
									<span className="rc-telemetry-stat__v" data-testid="stat-current-streak">
										{currentDiffTelemetry.currentStreak}d
									</span>
								</div>
								<div className="rc-telemetry-stat">
									<span className="rc-telemetry-stat__k">BEST STREAK</span>
									<span className="rc-telemetry-stat__v" data-testid="stat-best-streak">
										{currentDiffTelemetry.bestStreak}d
									</span>
								</div>
								<div className="rc-telemetry-stat">
									<span className="rc-telemetry-stat__k">TIER BEST SCORE</span>
									<span className="rc-telemetry-stat__v" data-testid="stat-best-score">
										{currentDiffTelemetry.bestScore}/500
									</span>
								</div>
								<div className="rc-telemetry-stat">
									<span className="rc-telemetry-stat__k">POOL DISCOVERED</span>
									<span className="rc-telemetry-stat__v" data-testid="stat-discovered-count">
										{telemetry.discoveredSlugs.length} / {entries.length}
									</span>
								</div>
							</div>

							{/* 5-Round Flight Funnel: Player Pull vs Top Target with Play-to-Build links */}
							<div className="rc-flight-breakdown" aria-label="5-round specimen breakdown">
								<div className="rc-flight-breakdown__head">
									<span>FLIGHT SPECIMEN LEDGER ({diffCfg.label.toUpperCase()})</span>
									<span>PLAY-TO-BUILD ARCHIVE LINKS ↗</span>
								</div>
								<div className="rc-flight-rows">
									{outcomes.map((o, idx) => {
										const pullTier: RoastTier = o.entry ? o.entry.roast_tier : 'Green Bean';
										return (
											<div key={`${o.promptId}-row-${idx}`} className="rc-flight-row">
												<div className="rc-flight-row__prompt">
													<span className="rc-flight-row__num">R{idx + 1}</span>
													<span>{o.question}</span>
												</div>
												<div className="rc-flight-row__links">
													<div className="rc-flight-cell">
														<span className="rc-flight-cell__label">YOUR PULL</span>
														<div className="rc-flight-cell__main">
															<PixelBean tier={pullTier} size={22} animate={false} />
															{o.entry ? (
																<div className="rc-flight-cell__text">
																	<span className="rc-flight-entry-name">
																		{o.entry.title} ({o.entry.roast_tier}, +{o.points})
																	</span>
																	{o.entry.hasWikiPage ? (
																		<a
																			href={getEntryWikiHref(o.entry)}
																			target="_blank"
																			rel="noopener noreferrer"
																			className="rc-spec-pill rc-spec-pill--wiki rc-spec-pill--sm"
																		>
																			Read Deep-Cited Entry →
																		</a>
																	) : (
																		<a
																			href={getContributeHref(o.entry.title, o.entry.category, o.promptId)}
																			target="_blank"
																			rel="noopener noreferrer"
																			className="rc-spec-pill rc-spec-pill--contrib rc-spec-pill--sm"
																		>
																			Undocumented Specimen · Help build the {o.entry.title} page →
																		</a>
																	)}
																</div>
															) : (
																<span className="rc-flight-miss">{o.guessText} (Green Bean, +0)</span>
															)}
														</div>
													</div>

													<div className="rc-flight-cell">
														<span className="rc-flight-cell__label">TOP TARGET</span>
														<div className="rc-flight-cell__main">
															<PixelBean tier={o.targetEntry.roast_tier} size={22} animate={false} />
															<div className="rc-flight-cell__text">
																<span className="rc-flight-entry-name">
																	{o.targetEntry.title} ({o.targetEntry.roast_tier}, +{o.targetEntry.roast_points})
																</span>
																{o.targetEntry.hasWikiPage ? (
																	<a
																		href={getEntryWikiHref(o.targetEntry)}
																		target="_blank"
																		rel="noopener noreferrer"
																		className="rc-spec-pill rc-spec-pill--wiki rc-spec-pill--sm"
																	>
																		Read Deep-Cited Entry →
																	</a>
																) : (
																	<a
																		href={getContributeHref(o.targetEntry.title, o.targetEntry.category, o.promptId)}
																		target="_blank"
																		rel="noopener noreferrer"
																		className="rc-spec-pill rc-spec-pill--contrib rc-spec-pill--sm"
																	>
																		Undocumented Specimen · Help build the {o.targetEntry.title} page →
																	</a>
																)}
															</div>
														</div>
													</div>
												</div>
											</div>
										);
									})}
								</div>
							</div>

							{/* Play-to-Contribute Trapdoor on Summary Card */}
							<div className="rc-unmatched-strip" data-testid="summary-contribute-trapdoor">
								<div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
									<a
										href={contributeSummaryHref}
										target="_blank"
										rel="noopener noreferrer"
										className="rc-contribute-summary-link"
									>
										Typed a real specialty cultivar, compound, origin, or process we missed? Submit it with a primary source →
									</a>
									{unmatchedTerms.length > 0 && (
										<span style={{ fontSize: '0.72rem', color: 'var(--cr-ink-muted)' }}>
											Unrecognized guesses from this flight:
										</span>
									)}
								</div>
								{unmatchedTerms.length > 0 && (
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
										{unmatchedTerms.map((item) => (
											<a
												key={item.term}
												href={getContributeHref(item.term, undefined, item.promptId)}
												target="_blank"
												rel="noopener noreferrer"
												className="pixel-btn pixel-btn--secondary pixel-btn--sm"
											>
												SUBMIT &ldquo;{item.term}&rdquo; →
											</a>
										))}
									</div>
								)}
							</div>

							<div className="rc-archive-tabs" role="tablist" aria-label="Answer Archive by Round">
								{outcomes.map((o, idx) => (
									<button
										key={`${o.promptId}-tab-${idx}`}
										type="button"
										role="tab"
										aria-selected={idx === activeArchiveTab}
										className={`rc-archive-tab ${idx === activeArchiveTab ? 'rc-archive-tab--active' : ''}`}
										onClick={() => {
											soundEngine.playKeyTick();
											setActiveArchiveTab(idx);
										}}
									>
										<span>Round {idx + 1}</span>
									</button>
								))}
							</div>

							{selectedArchiveOutcome && (
								<div className="rc-archive-panel" role="tabpanel">
									<div className="rc-archive-q">{selectedArchiveOutcome.question}</div>
									<div className="rc-archive-pick">
										Your pull:{' '}
										{selectedArchiveOutcome.entry ? (
											selectedArchiveOutcome.entry.hasWikiPage ? (
												<a
													href={getEntryWikiHref(selectedArchiveOutcome.entry)}
													target="_blank"
													rel="noopener noreferrer"
												>
													{selectedArchiveOutcome.entry.title} ({selectedArchiveOutcome.entry.roast_tier}, +
													{selectedArchiveOutcome.points} pts) ↗
												</a>
											) : (
												<a
													href={getContributeHref(
														selectedArchiveOutcome.entry.title,
														selectedArchiveOutcome.entry.category,
														selectedArchiveOutcome.promptId
													)}
													target="_blank"
													rel="noopener noreferrer"
												>
													{selectedArchiveOutcome.entry.title} ({selectedArchiveOutcome.entry.roast_tier}, +
													{selectedArchiveOutcome.points} pts · Build Page →)
												</a>
											)
										) : (
											<span>{selectedArchiveOutcome.guessText} (Green Bean, +0 pts)</span>
										)}
									</div>

									{/* Highlight 2-3 missed Nordic / Ultralight gems per round */}
									{missedRareGems.length > 0 && (
										<div className="rc-missed-gems" data-testid="missed-rare-gems">
											<div className="rc-missed-gems__head">
												MISSED NORDIC &amp; ULTRALIGHT SPECIMENS ({missedRareGems.length})
											</div>
											<div className="rc-missed-gems__list">
												{missedRareGems.map((gem) => {
													const href = gem.hasWikiPage
														? getEntryWikiHref(gem)
														: getContributeHref(
																gem.title,
																gem.category,
																selectedArchiveOutcome.promptId
														  );
													return (
														<a
															key={gem.slug}
															href={href}
															target="_blank"
															rel="noopener noreferrer"
															className="rc-missed-gem-card"
														>
															<PixelBean tier={gem.roast_tier} size={24} animate={false} />
															<div className="rc-missed-gem-card__body">
																<strong>{gem.title}</strong>
																<span>
																	{gem.roast_tier} (+{gem.roast_points}) ·{' '}
																	{gem.hasWikiPage ? 'Read Deep-Cited Entry →' : 'Help build page →'}
																</span>
															</div>
														</a>
													);
												})}
											</div>
										</div>
									)}

									<div className="rc-archive-grid">
										{selectedArchiveAnswers.map((ans) => {
											const isPicked = selectedArchiveOutcome.entry?.slug === ans.slug;
											const isMissedGem = !isPicked && ans.roast_tier === 'Ultralight';
											const href = ans.hasWikiPage
												? getEntryWikiHref(ans)
												: getContributeHref(ans.title, ans.category, selectedArchiveOutcome.promptId);
											return (
												<a
													key={ans.slug}
													href={href}
													target="_blank"
													rel="noopener noreferrer"
													className={`rc-archive-row ${
														isPicked
															? 'rc-archive-row--picked'
															: isMissedGem
															? 'rc-archive-row--gem'
															: ''
													}`}
												>
													<div className="rc-archive-row__left">
														<PixelBean tier={ans.roast_tier} size={20} animate={false} />
														<div>
															<div style={{ fontWeight: 700, fontSize: '0.84rem' }}>
																{ans.title} {ans.hasWikiPage ? '↗' : '+'}
															</div>
															<div
																style={{
																	fontFamily: 'var(--cr-font-mono)',
																	fontSize: '0.66rem',
																	color: 'var(--cr-ink-muted)',
																}}
															>
																{ans.roast_tier}
																{ans.hasWikiPage ? ' · Wiki' : ' · Build'}
															</div>
														</div>
													</div>
													<span
														style={{
															fontFamily: 'var(--cr-font-mono)',
															fontSize: '0.8rem',
															fontWeight: 700,
															color: PIP_COLORS[ans.roast_tier],
														}}
													>
														+{ans.roast_points}
													</span>
												</a>
											);
										})}
									</div>
								</div>
							)}
						</section>
					</main>
				)}
			</div>
		</div>
	);
}
