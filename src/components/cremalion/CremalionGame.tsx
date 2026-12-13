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
	formatShareRoastSheet,
	getDailyNumber,
	getUtcDateKey,
	loadTelemetry,
	saveTelemetry,
	type CremalionTelemetry,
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
import { AgtronDial } from './AgtronDial';
import { CremalionMascot, type MascotMood } from './CremalionMascot';
import { CuppingBowlPip } from './CuppingBowlPip';
import {
	getRoasteryZone,
	RoasteryBackdrop,
	type RoasteryZoneInfo,
	type ZoneImageAsset,
} from './RoasteryBackdrop';

const pool = rawPool as unknown as CremalionPoolData;

const ROUND_SECONDS = 25;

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
	Coal: 'Diner Default',
	'French / Vienna': '"Too Clever" Trap',
	'Full City': 'Third-Wave Classic',
	City: 'Specialty Fluent',
	Nordic: 'Deep-Cut Roaster',
	Ultralight: 'Archival Gem',
};

const PIP_COLORS: Record<RoastTier, string> = {
	Coal: '#4f433d',
	'French / Vienna': '#7d3e24',
	'Full City': '#c2551a',
	City: '#d19926',
	Nordic: '#1f7a6e',
	Ultralight: '#b88628',
};

function playTierSound(tier: RoastTier): void {
	if (tier === 'Coal' || tier === 'French / Vienna') {
		soundEngine.playTrapBuzz();
	} else if (tier === 'Nordic' || tier === 'Ultralight') {
		soundEngine.playRareArpeggio();
	} else {
		soundEngine.playGoodChime();
	}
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

	const [mode, setMode] = useState<GameMode>('daily');
	const [flight, setFlight] = useState<FlightPrompt[]>(() =>
		buildFlight({
			mode: 'daily',
			dateKey: getUtcDateKey(),
			entries,
			basePrompts,
		})
	);

	const [roundIndex, setRoundIndex] = useState(0);
	const [input, setInput] = useState('');
	const [muted, setMuted] = useState(false);
	const [zenMode, setZenMode] = useState(false); // false = Hardcore (25s), true = Casual (Zen)
	const [timeLeftMs, setTimeLeftMs] = useState(ROUND_SECONDS * 1000);
	const [outcomes, setOutcomes] = useState<RoundOutcome[]>([]);
	const [unmatchedTerms, setUnmatchedTerms] = useState<{ term: string; promptId: string }[]>([]);
	const [lastUnrecognized, setLastUnrecognized] = useState<{ term: string; promptId: string } | null>(null);
	const [phase, setPhase] = useState<'input' | 'revealed'>('input');
	const [activeOutcome, setActiveOutcome] = useState<RoundOutcome | null>(null);
	const [dialPreviewTier, setDialPreviewTier] = useState<RoastTier | null>(null);

	const [telemetry, setTelemetry] = useState<CremalionTelemetry>(() => ({
		completedDailyDates: [],
		currentStreak: 0,
		bestStreak: 0,
		bestScore: 0,
		discoveredSlugs: [],
		dailyRuns: {},
	}));

	const [displayScore, setDisplayScore] = useState(0);
	const [wrongShakeKey, setWrongShakeKey] = useState(0);
	const [wrongFlash, setWrongFlash] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const [ascensionToast, setAscensionToast] = useState<RoasteryZoneInfo | null>(null);

	const [activeArchiveTab, setActiveArchiveTab] = useState(0);
	const [copiedShare, setCopiedShare] = useState(false);

	const inputRef = useRef<HTMLInputElement>(null);
	const nextBtnRef = useRef<HTMLButtonElement>(null);
	const prevScoreRef = useRef(0);
	const prevFloorRef = useRef(1);
	const wrongTimerRef = useRef<number | null>(null);
	const toastTimerRef = useRef<number | null>(null);
	const recordedRunRef = useRef<string | null>(null);

	const hydrateCompletedDaily = useCallback(
		(storedRun: StoredDailyRun, dailyFlight: FlightPrompt[]) => {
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
			setZenMode(storedRun.casualMode);
			setOutcomes(restoredOutcomes);
			setRoundIndex(0);
			setActiveOutcome(null);
			setPhase('input');
			setActiveArchiveTab(0);
			recordedRunRef.current = `daily-${storedRun.dateKey}`;
		},
		[entries, entriesBySlug]
	);

	// Hydrate persisted mute state, daily telemetry, and any completed daily run on mount.
	useEffect(() => {
		setMuted(soundEngine.isMuted());
		const loaded = loadTelemetry(utcDateKey);
		setTelemetry(loaded);
		const existingDaily = loaded.dailyRuns[utcDateKey];
		if (existingDaily && existingDaily.outcomes.length === 5) {
			const dailyFlight = buildFlight({
				mode: 'daily',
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
		};
	}, [utcDateKey, entries, basePrompts, hydrateCompletedDaily]);

	const isFinished = outcomes.length === flight.length && phase === 'input';
	const currentPrompt = flight[roundIndex];
	const dailyCompletedToday = Boolean(telemetry.dailyRuns[utcDateKey]);

	const totalScore = useMemo(
		() => outcomes.reduce((sum, item) => sum + item.points, 0),
		[outcomes]
	);

	const activeZone = useMemo(() => getRoasteryZone(totalScore), [totalScore]);

	// Persist completed run telemetry (Daily streak/run lock vs Endless best score only).
	useEffect(() => {
		if (!isFinished || outcomes.length !== flight.length) return;
		const runSignature =
			mode === 'daily'
				? `daily-${utcDateKey}`
				: `endless-${outcomes.map((o) => `${o.promptId}:${o.entry?.slug || 'x'}`).join('|')}`;
		if (recordedRunRef.current === runSignature) return;
		recordedRunRef.current = runSignature;

		setTelemetry((prev) => {
			const newlyMatchedSlugs = outcomes
				.map((o) => o.entry?.slug)
				.filter((s): s is string => Boolean(s));
			const discoveredSlugs = Array.from(
				new Set([...prev.discoveredSlugs, ...newlyMatchedSlugs])
			);
			const bestScore = Math.max(prev.bestScore, totalScore);

			let completedDailyDates = prev.completedDailyDates;
			let dailyRuns = prev.dailyRuns;

			if (mode === 'daily') {
				completedDailyDates = Array.from(new Set([...prev.completedDailyDates, utcDateKey])).sort();
				dailyRuns = {
					...prev.dailyRuns,
					[utcDateKey]: {
						dateKey: utcDateKey,
						dailyNumber,
						totalScore,
						casualMode: zenMode,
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
				completedDailyDates,
				currentStreak: streaks.currentStreak,
				bestStreak: Math.max(prev.bestStreak, streaks.bestStreak),
				bestScore,
				discoveredSlugs,
				dailyRuns,
			};
			saveTelemetry(next);
			return next;
		});
	}, [isFinished, outcomes, flight.length, mode, utcDateKey, dailyNumber, totalScore, zenMode]);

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

	useEffect(() => {
		if (phase !== 'input' || isFinished || zenMode) return;

		let lastTick = performance.now();
		const id = window.setInterval(() => {
			const now = performance.now();
			const delta = now - lastTick;
			lastTick = now;

			setTimeLeftMs((prev) => {
				const next = prev - delta;
				return next <= 0 ? 0 : next;
			});
		}, 100);

		return () => window.clearInterval(id);
	}, [phase, isFinished, zenMode, roundIndex]);

	useEffect(() => {
		if (timeLeftMs === 0 && phase === 'input' && !isFinished && !zenMode && currentPrompt) {
			const timeoutOutcome: RoundOutcome = {
				promptId: currentPrompt.id,
				question: currentPrompt.question,
				guessText: '(Time Expired)',
				entry: null,
				targetEntry: currentPrompt.targetEntry,
				points: 0,
				timedOut: true,
			};
			soundEngine.playMissBlip();
			setErrorMsg(null);
			setLastUnrecognized(null);
			setDialPreviewTier(null);
			setActiveOutcome(timeoutOutcome);
			setOutcomes((prev) => [...prev, timeoutOutcome]);
			setPhase('revealed');
		}
	}, [timeLeftMs, phase, isFinished, zenMode, currentPrompt]);

	const handleNextPrompt = useCallback(() => {
		soundEngine.playKeyTick();
		setActiveOutcome(null);
		setErrorMsg(null);
		setLastUnrecognized(null);
		setWrongFlash(false);
		setDialPreviewTier(null);
		setInput('');
		setTimeLeftMs(ROUND_SECONDS * 1000);
		setPhase('input');

		if (roundIndex + 1 >= flight.length) {
			soundEngine.playVictoryFanfare();
			setActiveArchiveTab(0);
		} else {
			setRoundIndex((i) => i + 1);
			window.setTimeout(() => inputRef.current?.focus(), 30);
		}
	}, [roundIndex, flight.length]);

	// Keyboard UX: Enter advances from revealed state, Esc clears input in input state.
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

	const mascotMood: MascotMood = useMemo(() => {
		if (phase === 'revealed' && activeOutcome?.entry) return 'leap';
		if (wrongFlash) return 'wrong';
		if (phase === 'input' && input.trim().length > 0) return 'typing';
		return 'idle';
	}, [phase, activeOutcome, wrongFlash, input]);

	const mascotTier: RoastTier = useMemo(() => {
		if (phase === 'revealed' && activeOutcome?.entry) return activeOutcome.entry.roast_tier;
		if (isFinished) return getRoastProfileTitle(totalScore).tier;
		return 'Full City';
	}, [phase, activeOutcome, isFinished, totalScore]);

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

	const startModeFlight = (nextMode: GameMode) => {
		soundEngine.playKeyTick();
		recordedRunRef.current = null;
		setMode(nextMode);
		setCopiedShare(false);
		setErrorMsg(null);
		setLastUnrecognized(null);
		setWrongFlash(false);
		setDialPreviewTier(null);
		setInput('');
		setTimeLeftMs(ROUND_SECONDS * 1000);

		const nextFlight = buildFlight({
			mode: nextMode,
			dateKey: utcDateKey,
			entries,
			basePrompts,
		});
		setFlight(nextFlight);

		if (nextMode === 'daily') {
			const existingDaily = telemetry.dailyRuns[utcDateKey];
			if (existingDaily && existingDaily.outcomes.length === nextFlight.length) {
				hydrateCompletedDaily(existingDaily, nextFlight);
				return;
			}
		}

		prevScoreRef.current = 0;
		prevFloorRef.current = 1;
		setDisplayScore(0);
		setAscensionToast(null);
		setRoundIndex(0);
		setOutcomes([]);
		setUnmatchedTerms([]);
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
			const outcome: RoundOutcome = {
				promptId: currentPrompt.id,
				question: currentPrompt.question,
				guessText: trimmed,
				entry: match.entry,
				targetEntry: currentPrompt.targetEntry,
				points: match.entry.roast_points,
			};
			playTierSound(match.entry.roast_tier);
			recordMatchedDiscovery(match.entry.slug);
			setErrorMsg(null);
			setLastUnrecognized(null);
			setWrongFlash(false);
			setDialPreviewTier(null);
			setActiveOutcome(outcome);
			setOutcomes((prev) => [...prev, outcome]);
			setPhase('revealed');
			return;
		}

		soundEngine.playMissBlip();
		setWrongShakeKey((k) => k + 1);
		setWrongFlash(true);
		if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
		wrongTimerRef.current = window.setTimeout(() => setWrongFlash(false), 900);

		if (match.status === 'already_used') {
			setErrorMsg(`"${match.entry.title}" was already pulled in this flight — name another specimen`);
			setLastUnrecognized(null);
		} else if (match.status === 'wrong_prompt') {
			setErrorMsg(`"${match.entry.title}" fits another category — try an answer for this prompt`);
			setLastUnrecognized(null);
		} else {
			setErrorMsg(`"${trimmed}" is not in the verified archive yet`);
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
		const outcome: RoundOutcome = {
			promptId: currentPrompt.id,
			question: currentPrompt.question,
			guessText: '(Skipped)',
			entry: null,
			targetEntry: currentPrompt.targetEntry,
			points: 0,
			skipped: true,
		};
		soundEngine.playMissBlip();
		setErrorMsg(null);
		setLastUnrecognized(null);
		setDialPreviewTier(null);
		setActiveOutcome(outcome);
		setOutcomes((prev) => [...prev, outcome]);
		setPhase('revealed');
	};

	const shareSheetText = useMemo(() => {
		const tierEmojis = outcomes.map((o) =>
			o.entry ? ROAST_TIERS[o.entry.roast_tier].emoji : '✖️'
		);
		const playUrl =
			typeof window !== 'undefined'
				? `${window.location.origin}${withBase('/play/')}`
				: withBase('/play/');
		return formatShareRoastSheet({
			mode,
			dailyNumber,
			totalScore,
			tierEmojis,
			casualMode: zenMode,
			currentStreak: telemetry.currentStreak,
			discoveredCount: telemetry.discoveredSlugs.length,
			totalSpecimens: entries.length,
			playUrl,
		});
	}, [
		outcomes,
		mode,
		dailyNumber,
		totalScore,
		zenMode,
		telemetry.currentStreak,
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
	const timerPercent = Math.max(0, Math.min(100, (timeLeftMs / (ROUND_SECONDS * 1000)) * 100));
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

	const activeDialTier =
		phase === 'revealed' && activeOutcome?.entry ? activeOutcome.entry.roast_tier : null;

	const latestUnmatched = unmatchedTerms[unmatchedTerms.length - 1];
	const contributeSummaryHref = latestUnmatched
		? withBase(
				`/contribute/?term=${encodeURIComponent(latestUnmatched.term)}&prompt=${encodeURIComponent(
					latestUnmatched.promptId
				)}`
		  )
		: withBase('/contribute/');

	return (
		<div className="cremalion-stage not-content">
			<RoasteryBackdrop score={totalScore} zoneImages={zoneImages} />

			<div className="rc-foreground">
				{/* Whisper-Minimal Corner HUD Plates: leaves upper & middle 80%+ completely open */}
				<header className="rc-top-corners" aria-label="Game corner telemetry">
					<div className="rc-corner-plate">
						<a href={withBase('/')} className="rc-back-link">
							← ARCHIVE
						</a>
						<span className="rc-wordmark">CREMALION</span>
						<span className="rc-mode-pill" data-testid="cremalion-mode-pill">
							{mode === 'daily' ? `DAILY #${dailyNumber}` : 'ENDLESS'}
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

							<section className="rc-console" aria-live="polite">
								{/* Brass Ledge: 5 Physical Cupping Bowls + Mode Toggle + Timer/Zen Switch */}
								<div className="rc-console-ledge">
									<div className="rc-bowls-rack" aria-label="Cupping bowl round progress">
										{flight.map((p, idx) => {
											const done = outcomes[idx];
											const isCurrent = idx === roundIndex && phase === 'input';
											const tooltip = done?.entry
												? `${done.entry.title} (${done.entry.roast_tier}, +${done.points} pts)`
												: done
												? `${done.guessText} (+0 pts)`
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

									<div className="rc-console-controls">
										<div className="rc-mode-switch" role="group" aria-label="Game mode selector">
											<button
												type="button"
												className={`rc-mode-btn ${mode === 'daily' ? 'rc-mode-btn--active' : ''}`}
												onClick={() => startModeFlight('daily')}
												data-testid="mode-daily-btn"
											>
												DAILY #{dailyNumber}{dailyCompletedToday ? ' ✓' : ''}
											</button>
											<button
												type="button"
												className={`rc-mode-btn ${mode === 'endless' ? 'rc-mode-btn--active' : ''}`}
												onClick={() => startModeFlight('endless')}
												data-testid="mode-endless-btn"
											>
												ENDLESS
											</button>
										</div>

										<span className="rc-sample-counter">
											SAMPLE {roundIndex + 1}/{flight.length}
										</span>

										<span className="rc-discovery-mini" title="Unique specimens unlocked across runs">
											{telemetry.discoveredSlugs.length}/{entries.length} FOUND
										</span>

										<button
											type="button"
											className={`rc-zen-btn ${zenMode ? 'rc-zen-btn--active' : ''}`}
											onClick={() => {
												soundEngine.playKeyTick();
												setZenMode((z) => !z);
											}}
											aria-pressed={zenMode}
											title="Toggle Casual (Zen, timer paused) vs Hardcore (25s timer)"
											data-testid="zen-mode-btn"
										>
											{zenMode ? 'CASUAL · ZEN' : 'HARDCORE · 25s'}
										</button>
									</div>
								</div>

								{/* Lower Console Deck: Sweeping Agtron Spectrometer Dial + Prompt/Reveal */}
								<div className="rc-console-deck">
									<AgtronDial
										activeTier={activeDialTier}
										previewTier={dialPreviewTier}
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
															zenMode
																? 'rc-timer-fill--zen'
																: timeLeftMs < 6000
																? 'rc-timer-fill--urgent'
																: ''
														}`}
														style={{ width: `${zenMode ? 100 : timerPercent}%` }}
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
														{zenMode
															? 'Casual Zen mode · timer paused (Esc clears)'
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
														href={withBase(
															`/contribute/?term=${encodeURIComponent(
																lastUnrecognized.term
															)}&prompt=${encodeURIComponent(lastUnrecognized.promptId)}`
														)}
														target="_blank"
														rel="noopener noreferrer"
														className="rc-contribute-link"
													>
														Typed a real specialty cultivar, compound, or process we missed? Submit it with a source →
													</a>
												</div>
											)}
										</div>
									) : (
										activeOutcome && (
											<div className="rc-prompt-deck">
												{activeOutcome.entry ? (
													<>
														<div className="rc-reveal-top">
															<span
																className={`rc-roast-stamp rc-roast-stamp--${activeOutcome.entry.roast_tier
																	.toLowerCase()
																	.replace(/[^a-z0-9]+/g, '-')}`}
															>
																{activeOutcome.entry.roast_tier}
															</span>
															<span className="rc-flavor-chip">
																{FLAVOR_TAGS[activeOutcome.entry.roast_tier]}
															</span>
															<span className="rc-pts-badge">+{activeOutcome.points} PTS</span>
														</div>

														<div className="rc-reveal-row">
															<div>
																<h2 className="rc-reveal-title">
																	<a
																		href={withBase(activeOutcome.entry.url)}
																		target="_blank"
																		rel="noopener noreferrer"
																	>
																		{activeOutcome.entry.title} ↗
																	</a>
																</h2>
																<p className="rc-reveal-summary">{activeOutcome.entry.summary}</p>
															</div>
															<button
																ref={nextBtnRef}
																type="button"
																className="pixel-btn"
																onClick={handleNextPrompt}
															>
																{roundIndex + 1 >= flight.length
																	? 'OPEN CUPPING LEDGER →'
																	: 'NEXT SAMPLE →'}
															</button>
														</div>
													</>
												) : (
													<>
														<div className="rc-reveal-top">
															<span className="rc-roast-stamp rc-roast-stamp--coal">
																{activeOutcome.timedOut ? 'TIME UP' : 'SKIPPED'}
															</span>
															<span className="rc-pts-badge">+0 PTS</span>
														</div>
														<div className="rc-reveal-row">
															<div>
																<h2 className="rc-reveal-title">No sample pulled</h2>
																<p className="rc-reveal-summary">
																	Top target answers unlock on your Post-Run Cupping Ledger.
																</p>
															</div>
															<button
																ref={nextBtnRef}
																type="button"
																className="pixel-btn"
																onClick={handleNextPrompt}
															>
																{roundIndex + 1 >= flight.length
																	? 'OPEN CUPPING LEDGER →'
																	: 'NEXT SAMPLE →'}
															</button>
														</div>
													</>
												)}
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
										· {zenMode ? 'CASUAL (ZEN)' : 'HARDCORE (25s)'} · {activeZone.pillLabel.toUpperCase()}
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
									<CremalionMascot mood="leap" tier={profile.tier} size={82} />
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
											onClick={() => startModeFlight('endless')}
											data-testid="play-endless-btn"
										>
											{mode === 'daily' ? 'PRACTICE ENDLESS →' : 'PULL NEW FLIGHT'}
										</button>
										{mode === 'endless' && (
											<button
												type="button"
												className="pixel-btn pixel-btn--secondary"
												onClick={() => startModeFlight('daily')}
											>
												{dailyCompletedToday ? `VIEW DAILY #${dailyNumber}` : `PLAY DAILY #${dailyNumber}`}
											</button>
										)}
									</div>
								</div>
							</div>

							{/* Persistent Telemetry Strip */}
							<div className="rc-telemetry-strip" aria-label="Player archive telemetry">
								<div className="rc-telemetry-stat">
									<span className="rc-telemetry-stat__k">DAILY STREAK</span>
									<span className="rc-telemetry-stat__v" data-testid="stat-current-streak">
										{telemetry.currentStreak}d
									</span>
								</div>
								<div className="rc-telemetry-stat">
									<span className="rc-telemetry-stat__k">BEST STREAK</span>
									<span className="rc-telemetry-stat__v" data-testid="stat-best-streak">
										{telemetry.bestStreak}d
									</span>
								</div>
								<div className="rc-telemetry-stat">
									<span className="rc-telemetry-stat__k">BEST SCORE</span>
									<span className="rc-telemetry-stat__v" data-testid="stat-best-score">
										{telemetry.bestScore}/500
									</span>
								</div>
								<div className="rc-telemetry-stat">
									<span className="rc-telemetry-stat__k">ARCHIVE DISCOVERED</span>
									<span className="rc-telemetry-stat__v" data-testid="stat-discovered-count">
										{telemetry.discoveredSlugs.length} / {entries.length} Specimens
									</span>
								</div>
							</div>

							{/* 5-Round Flight Funnel: Player Match vs Highest-Scoring Target */}
							<div className="rc-flight-breakdown" aria-label="5-round specimen breakdown">
								<div className="rc-flight-breakdown__head">
									<span>FLIGHT SPECIMEN LEDGER</span>
									<span>OPEN ANY DOSSIER IN NEW TAB ↗</span>
								</div>
								<div className="rc-flight-rows">
									{outcomes.map((o, idx) => (
										<div key={`${o.promptId}-row-${idx}`} className="rc-flight-row">
											<div className="rc-flight-row__prompt">
												<span className="rc-flight-row__num">R{idx + 1}</span>
												<span>{o.question}</span>
											</div>
											<div className="rc-flight-row__links">
												<div className="rc-flight-cell">
													<span className="rc-flight-cell__label">YOUR PULL</span>
													{o.entry ? (
														<a
															href={withBase(o.entry.url)}
															target="_blank"
															rel="noopener noreferrer"
															className="rc-flight-link"
														>
															{o.entry.title} ({o.entry.roast_tier}, +{o.points}) ↗
														</a>
													) : (
														<span className="rc-flight-miss">{o.guessText} (+0)</span>
													)}
												</div>
												<div className="rc-flight-cell">
													<span className="rc-flight-cell__label">TOP TARGET</span>
													<a
														href={withBase(o.targetEntry.url)}
														target="_blank"
														rel="noopener noreferrer"
														className="rc-flight-link rc-flight-link--target"
													>
														{o.targetEntry.title} ({o.targetEntry.roast_tier}, +{o.targetEntry.roast_points}) ↗
													</a>
												</div>
											</div>
										</div>
									))}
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
										Typed a real specialty cultivar, compound, or process we missed? Submit it with a source →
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
												href={withBase(
													`/contribute/?term=${encodeURIComponent(
														item.term
													)}&prompt=${encodeURIComponent(item.promptId)}`
												)}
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
											<a
												href={withBase(selectedArchiveOutcome.entry.url)}
												target="_blank"
												rel="noopener noreferrer"
											>
												{selectedArchiveOutcome.entry.title} ({selectedArchiveOutcome.entry.roast_tier}, +
												{selectedArchiveOutcome.points} pts) ↗
											</a>
										) : (
											<span>{selectedArchiveOutcome.guessText} (+0 pts)</span>
										)}
									</div>

									<div className="rc-archive-grid">
										{selectedArchiveAnswers.map((ans) => {
											const isPicked = selectedArchiveOutcome.entry?.slug === ans.slug;
											const isMissedGem = !isPicked && ans.roast_tier === 'Ultralight';
											return (
												<a
													key={ans.slug}
													href={withBase(ans.url)}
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
													<div>
														<div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{ans.title} ↗</div>
														<div
															style={{
																fontFamily: 'var(--cr-font-mono)',
																fontSize: '0.68rem',
																color: 'var(--cr-ink-muted)',
															}}
														>
															{ans.roast_tier}
															{isMissedGem ? ' · ULTRALIGHT GEM' : ''}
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
