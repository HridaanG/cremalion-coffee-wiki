import React, { useEffect, useMemo, useRef, useState } from 'react';
import rawPool from '../../data/cremalion-pool.json';
import {
	getRoastProfileTitle,
	ROAST_TIERS,
	type RoastTier,
} from '../../lib/coffeeMeta';
import {
	matchGuessForPrompt,
	type CremalionPoolData,
	type PoolEntry,
} from '../../lib/cremalionMatcher';
import { soundEngine } from '../../lib/soundEngine';
import { withBase } from '../../lib/url';
import { CremalionMascot, type MascotMood } from './CremalionMascot';
import { getRoasteryZone, RoasteryBackdrop, type RoasteryZoneInfo } from './RoasteryBackdrop';

const pool = rawPool as unknown as CremalionPoolData;

const ROUND_SECONDS = 25;

interface RoundOutcome {
	promptId: string;
	question: string;
	guessText: string;
	entry: PoolEntry | null;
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
	Ultralight: 'One in a Cremalion',
};

const PIP_COLORS: Record<RoastTier, string> = {
	Coal: '#4f433d',
	'French / Vienna': '#7d3e24',
	'Full City': '#d96b27',
	City: '#e6a82e',
	Nordic: '#2a9d8f',
	Ultralight: '#ffd166',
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

export function CremalionGame() {
	const prompts = pool.prompts;
	const entries = pool.entries;

	const [roundIndex, setRoundIndex] = useState(0);
	const [input, setInput] = useState('');
	const [muted, setMuted] = useState(false);
	const [zenMode, setZenMode] = useState(false);
	const [timeLeftMs, setTimeLeftMs] = useState(ROUND_SECONDS * 1000);
	const [outcomes, setOutcomes] = useState<RoundOutcome[]>([]);
	const [unmatchedTerms, setUnmatchedTerms] = useState<{ term: string; promptId: string }[]>([]);
	const [phase, setPhase] = useState<'input' | 'revealed'>('input');
	const [activeOutcome, setActiveOutcome] = useState<RoundOutcome | null>(null);

	const [displayScore, setDisplayScore] = useState(0);
	const [wrongShakeKey, setWrongShakeKey] = useState(0);
	const [wrongFlash, setWrongFlash] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const [ascensionToast, setAscensionToast] = useState<RoasteryZoneInfo | null>(null);

	const [activeArchiveTab, setActiveArchiveTab] = useState(0);
	const [copiedShare, setCopiedShare] = useState(false);
	const [submitModalOpen, setSubmitModalOpen] = useState(false);
	const [submitDraft, setSubmitDraft] = useState('');
	const [copiedDraft, setCopiedDraft] = useState(false);

	const inputRef = useRef<HTMLInputElement>(null);
	const prevScoreRef = useRef(0);
	const prevFloorRef = useRef(1);
	const wrongTimerRef = useRef<number | null>(null);
	const toastTimerRef = useRef<number | null>(null);

	useEffect(() => {
		setMuted(soundEngine.isMuted());
		return () => {
			if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
			if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
		};
	}, []);

	const isFinished = outcomes.length === prompts.length && phase === 'input';
	const currentPrompt = prompts[roundIndex];

	const totalScore = useMemo(
		() => outcomes.reduce((sum, item) => sum + item.points, 0),
		[outcomes]
	);

	const activeZone = useMemo(() => getRoasteryZone(totalScore), [totalScore]);

	// Rolling odometer score animation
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

	// Floor ascension toast when crossing thresholds (100, 250, 375)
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

	// 25-second slim countdown timer (pauses in Zen Mode)
	useEffect(() => {
		if (phase !== 'input' || isFinished || zenMode) return;

		let lastTick = performance.now();
		const id = window.setInterval(() => {
			const now = performance.now();
			const delta = now - lastTick;
			lastTick = now;

			setTimeLeftMs((prev) => {
				const next = prev - delta;
				if (next <= 0) {
					return 0;
				}
				return next;
			});
		}, 100);

		return () => window.clearInterval(id);
	}, [phase, isFinished, zenMode, roundIndex]);

	// Handle timeout expiry cleanly when timeLeftMs hits 0
	useEffect(() => {
		if (timeLeftMs === 0 && phase === 'input' && !isFinished && !zenMode && currentPrompt) {
			const timeoutOutcome: RoundOutcome = {
				promptId: currentPrompt.id,
				question: currentPrompt.question,
				guessText: '(Time Expired)',
				entry: null,
				points: 0,
				timedOut: true,
			};
			soundEngine.playMissBlip();
			setErrorMsg(null);
			setActiveOutcome(timeoutOutcome);
			setOutcomes((prev) => [...prev, timeoutOutcome]);
			setPhase('revealed');
		}
	}, [timeLeftMs, phase, isFinished, zenMode, currentPrompt]);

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

	const openSubmitModal = (term: string, promptId: string) => {
		const yaml = `---
title: "${term}"
description: "Suggested specialty coffee compendium entry."
category: "varietals"
roast_tier: "Nordic"
roast_points: 85
aliases: ["${term}"]
prompts: ["${promptId}"]
specs:
  Origin: "TBD"
  Profile: "TBD"
---

## Field Notes
Nominated by a Cremalion player after Weekly Run #01.
`;
		setSubmitDraft(yaml);
		setCopiedDraft(false);
		setSubmitModalOpen(true);
	};

	const handleFormSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (!currentPrompt || phase !== 'input' || isFinished) return;

		const trimmed = input.trim();
		if (!trimmed) return;

		const match = matchGuessForPrompt(trimmed, currentPrompt.id, entries);

		if (match.status === 'matched') {
			const outcome: RoundOutcome = {
				promptId: currentPrompt.id,
				question: currentPrompt.question,
				guessText: trimmed,
				entry: match.entry,
				points: match.entry.roast_points,
			};
			playTierSound(match.entry.roast_tier);
			setErrorMsg(null);
			setWrongFlash(false);
			setActiveOutcome(outcome);
			setOutcomes((prev) => [...prev, outcome]);
			setPhase('revealed');
			return;
		}

		// Unrecognized or wrong-prompt guess: gentle shake + smoke puff + clear input smoothly
		soundEngine.playMissBlip();
		setWrongShakeKey((k) => k + 1);
		setWrongFlash(true);
		if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
		wrongTimerRef.current = window.setTimeout(() => setWrongFlash(false), 900);

		setErrorMsg(
			match.status === 'wrong_prompt'
				? 'Fits another category — try an answer for this prompt'
				: 'Not in archive — try another term or submit it after the run'
		);
		if (match.status === 'unverified') {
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
			points: 0,
			skipped: true,
		};
		soundEngine.playMissBlip();
		setErrorMsg(null);
		setActiveOutcome(outcome);
		setOutcomes((prev) => [...prev, outcome]);
		setPhase('revealed');
	};

	const handleNextPrompt = () => {
		soundEngine.playKeyTick();
		setActiveOutcome(null);
		setErrorMsg(null);
		setWrongFlash(false);
		setInput('');
		setTimeLeftMs(ROUND_SECONDS * 1000);
		setPhase('input');

		if (roundIndex + 1 >= prompts.length) {
			soundEngine.playVictoryFanfare();
			setActiveArchiveTab(0);
		} else {
			setRoundIndex((i) => i + 1);
			window.setTimeout(() => inputRef.current?.focus(), 30);
		}
	};

	const handleRestart = () => {
		soundEngine.playKeyTick();
		prevScoreRef.current = 0;
		prevFloorRef.current = 1;
		setDisplayScore(0);
		setAscensionToast(null);
		setRoundIndex(0);
		setInput('');
		setTimeLeftMs(ROUND_SECONDS * 1000);
		setOutcomes([]);
		setUnmatchedTerms([]);
		setActiveOutcome(null);
		setErrorMsg(null);
		setWrongFlash(false);
		setCopiedShare(false);
		setPhase('input');
		window.setTimeout(() => inputRef.current?.focus(), 30);
	};

	const shareGridString = useMemo(() => {
		const emojis = outcomes
			.map((o) => (o.entry ? ROAST_TIERS[o.entry.roast_tier].emoji : '✖️'))
			.join(' ');
		return `CREMALION #01 — ${totalScore}/500 | ${emojis} | ${activeZone.pillLabel}`;
	}, [outcomes, totalScore, activeZone.pillLabel]);

	const copyShareGrid = async () => {
		soundEngine.playKeyTick();
		const text = `${shareGridString}\n${window.location.href}`;
		try {
			await navigator.clipboard.writeText(text);
			setCopiedShare(true);
			window.setTimeout(() => setCopiedShare(false), 2200);
		} catch {
			// Ignore if clipboard blocked
		}
	};

	const profile = getRoastProfileTitle(totalScore);
	const timerPercent = Math.max(0, Math.min(100, (timeLeftMs / (ROUND_SECONDS * 1000)) * 100));
	const selectedArchiveOutcome = outcomes[activeArchiveTab] || outcomes[0];
	const selectedArchiveAnswers = useMemo(() => {
		if (!selectedArchiveOutcome) return [];
		return entries
			.filter((e) => e.prompts.includes(selectedArchiveOutcome.promptId))
			.sort((a, b) => b.roast_points - a.roast_points);
	}, [entries, selectedArchiveOutcome]);

	return (
		<div className="cremalion-stage kr-stage not-content">
			<RoasteryBackdrop score={totalScore} />

			<div className="kr-foreground">
				{/* Slim Single-Line Espresso-Glass Top HUD */}
				<header className="kr-topbar" aria-label="Game status bar">
					<div className="kr-topbar__left">
						<a href={withBase('/')} className="kr-back-link">
							← Wiki
						</a>
						<span className="kr-wordmark">CREMALION</span>
					</div>

					{/* 5 Minimal Glowing Coffee-Bean Pips */}
					<div className="kr-pips" aria-label="Round progress">
						{prompts.map((p, idx) => {
							const done = outcomes[idx];
							const isCurrent = !isFinished && idx === roundIndex && phase === 'input';
							const pipColor = done?.entry
								? PIP_COLORS[done.entry.roast_tier]
								: done
								? 'rgba(247, 239, 229, 0.22)'
								: undefined;
							const tooltip = done?.entry
								? `Round ${idx + 1}: ${done.entry.title} (+${done.points} pts)`
								: done
								? `Round ${idx + 1}: ${done.guessText} (0 pts)`
								: `Round ${idx + 1}: ${p.question}`;

							return (
								<div
									key={p.id}
									className={`kr-pip ${isCurrent ? 'kr-pip--current' : ''} ${
										done ? 'kr-pip--done' : ''
									}`}
									title={tooltip}
									aria-label={tooltip}
									style={
										pipColor
											? {
													backgroundColor: pipColor,
													boxShadow: done?.entry ? `0 0 10px ${pipColor}` : undefined,
											  }
											: undefined
									}
								>
									<span className="kr-pip__seam" aria-hidden="true" />
									<span className="kr-pip__tooltip" role="tooltip">
										{tooltip}
									</span>
								</div>
							);
						})}
					</div>

					<div className="kr-topbar__right">
						<div className="kr-score-odometer" data-testid="cremalion-score">
							<span>{displayScore}</span>
							<span className="kr-score-denom">/ 500</span>
						</div>

						<div className="kr-floor-pill" data-testid="roastery-zone-pill">
							{activeZone.pillLabel}
						</div>

						<button
							type="button"
							className="kr-icon-btn"
							onClick={toggleMute}
							aria-pressed={muted}
							aria-label={muted ? 'Unmute 8-bit audio' : 'Mute 8-bit audio'}
							title={muted ? 'Unmute audio' : 'Mute audio'}
						>
							{muted ? (
								<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
									<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
									<line x1="23" y1="9" x2="17" y2="15" />
									<line x1="17" y1="9" x2="23" y2="15" />
								</svg>
							) : (
								<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
									<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
									<path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
									<path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
								</svg>
							)}
						</button>
					</div>
				</header>

				{/* Floor Ascension Toast */}
				{ascensionToast && (
					<div className="kr-ascension-toast" role="status">
						<span>↑ Ascended to {ascensionToast.pillLabel}</span>
						<span className="kr-ascension-agtron">{ascensionToast.agtronNote}</span>
					</div>
				)}

				{/* Center Stage: Floating Glass Console + Living Mascot */}
				<main className="kr-center">
					{!isFinished && currentPrompt ? (
						<div className="kr-stage-cluster">
							<section
								className={`kr-glass-console ${phase === 'revealed' ? 'kr-glass-console--reveal' : ''}`}
								aria-live="polite"
							>
								{phase === 'input' ? (
									<div key={wrongShakeKey} className={wrongFlash ? 'cr-shake' : ''}>
										<div className="kr-console-meta">
											<span>Round {roundIndex + 1} of {prompts.length}</span>
											<button
												type="button"
												className={`kr-zen-pill ${zenMode ? 'kr-zen-pill--active' : ''}`}
												onClick={() => {
													soundEngine.playKeyTick();
													setZenMode((z) => !z);
												}}
												aria-pressed={zenMode}
											>
												{zenMode ? 'Zen Mode: On' : 'Zen Mode'}
											</button>
										</div>

										<h1 className="kr-prompt-title">{currentPrompt.question}</h1>
										<p className="kr-prompt-hint">{currentPrompt.hint}</p>

										<form onSubmit={handleFormSubmit} className="kr-input-shell">
											<div className="kr-input-row">
												<input
													ref={inputRef}
													type="text"
													className="kr-input"
													value={input}
													placeholder="Type your answer..."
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
												/>
												<button
													type="submit"
													className="kr-submit-btn"
													aria-label="Submit answer"
												>
													→
												</button>
											</div>

											{/* 25-Second Slim Countdown Bar */}
											<div className="kr-timer-track" aria-hidden="true">
												<div
													className={`kr-timer-fill ${
														zenMode
															? 'kr-timer-fill--zen'
															: timeLeftMs < 6000
															? 'kr-timer-fill--urgent'
															: ''
													}`}
													style={{ width: `${zenMode ? 100 : timerPercent}%` }}
												/>
											</div>
										</form>

										<div className="kr-console-subrow">
											{errorMsg ? (
												<span className="kr-error-text" role="alert">
													{errorMsg}
												</span>
											) : (
												<span className="kr-timer-readout">
													{zenMode
														? 'Timer paused'
														: `${(timeLeftMs / 1000).toFixed(1)}s`}
												</span>
											)}
											<button
												type="button"
												className="kr-skip-link"
												onClick={handleSkipRound}
											>
												Skip round
											</button>
										</div>
									</div>
								) : (
									activeOutcome && (
										<div className="kr-reveal-body">
											{activeOutcome.entry ? (
												<>
													<div className="kr-reveal-banner-row">
														<span
															className={`kr-tier-banner kr-tier-banner--${activeOutcome.entry.roast_tier
																.toLowerCase()
																.replace(/[^a-z0-9]+/g, '-')}`}
														>
															{activeOutcome.entry.roast_tier}
														</span>
														<span className="kr-flavor-tag">
															{FLAVOR_TAGS[activeOutcome.entry.roast_tier]}
														</span>
														<span className="kr-point-delta">
															+{activeOutcome.points} PTS
														</span>
													</div>

													<h2 className="kr-reveal-title">
														<a href={withBase(activeOutcome.entry.url)}>
															{activeOutcome.entry.title} ↗
														</a>
													</h2>

													<div className="kr-reveal-agtron">
														{ROAST_TIERS[activeOutcome.entry.roast_tier].agtron}
													</div>

													<p className="kr-reveal-summary">
														{activeOutcome.entry.summary}
													</p>
												</>
											) : (
												<>
													<div className="kr-reveal-banner-row">
														<span className="kr-tier-banner kr-tier-banner--coal">
															{activeOutcome.timedOut ? 'Time Up' : 'Skipped'}
														</span>
														<span className="kr-point-delta">+0 PTS</span>
													</div>
													<h2 className="kr-reveal-title">No sample pulled</h2>
													<p className="kr-reveal-summary">
														Valid entries for this prompt will be unlocked in your
														Post-Game Cupping Sheet.
													</p>
												</>
											)}

											<div className="kr-reveal-actions">
												<button
													type="button"
													className="kr-primary-btn"
													onClick={handleNextPrompt}
												>
													{roundIndex + 1 >= prompts.length
														? 'View Cupping Sheet →'
														: 'Next Prompt →'}
												</button>
											</div>
										</div>
									)
								)}
							</section>

							{/* Living Cremalion Spirit inside the roastery scene */}
							<div className="kr-mascot-slot">
								<CremalionMascot mood={mascotMood} tier={mascotTier} size={118} />
							</div>
						</div>
					) : (
						/* Seamless Post-Game Cupping Recap */
						<section className="kr-cupping-recap" aria-label="Post-Game Cupping Sheet">
							<div className="kr-recap-header">
								<div className="kr-recap-rank-col">
									<div className="kr-recap-eyebrow">Cupping Recap · {activeZone.pillLabel}</div>
									<h1 className="kr-recap-rank">{profile.title}</h1>
									<div className="kr-recap-score">
										{totalScore} <span>/ 500 pts</span>
									</div>
									<p className="kr-recap-note">{profile.note}</p>

									{/* 5-Pip Visual Recap Row */}
									<div className="kr-recap-pips" aria-label="5-round score breakdown">
										{outcomes.map((o, idx) => {
											const col = o.entry
												? PIP_COLORS[o.entry.roast_tier]
												: 'rgba(247, 239, 229, 0.2)';
											return (
												<div key={o.promptId} className="kr-recap-pip-item">
													<span
														className="kr-pip"
														style={{ backgroundColor: col, boxShadow: `0 0 8px ${col}` }}
													/>
													<span className="kr-recap-pip-pts">
														R{idx + 1}: +{o.points}
													</span>
												</div>
											);
										})}
									</div>
								</div>

								<div className="kr-recap-actions-col">
									<CremalionMascot mood="leap" tier={profile.tier} size={86} />
									<div className="kr-recap-btns">
										<button
											type="button"
											className="kr-primary-btn"
											onClick={copyShareGrid}
										>
											{copiedShare ? 'Copied Share Grid!' : 'Copy Share Grid'}
										</button>
										<button
											type="button"
											className="kr-secondary-btn"
											onClick={handleRestart}
										>
											Play Again
										</button>
									</div>
								</div>
							</div>

							{unmatchedTerms.length > 0 && (
								<div className="kr-unmatched-bar">
									<span>Unindexed guesses from your run:</span>
									<div className="kr-unmatched-list">
										{unmatchedTerms.map((item) => (
											<button
												key={item.term}
												type="button"
												className="kr-secondary-btn kr-secondary-btn--sm"
												onClick={() => openSubmitModal(item.term, item.promptId)}
											>
												Submit &ldquo;{item.term}&rdquo; to Wiki
											</button>
										))}
									</div>
								</div>
							)}

							{/* Compact Tabbed Answer Archive */}
							<div className="kr-archive-wrap">
								<div className="kr-archive-tabs" role="tablist" aria-label="Answer Archive by Round">
									{outcomes.map((o, idx) => {
										const col = o.entry
											? PIP_COLORS[o.entry.roast_tier]
											: 'rgba(247, 239, 229, 0.25)';
										const active = idx === activeArchiveTab;
										return (
											<button
												key={o.promptId}
												type="button"
												role="tab"
												aria-selected={active}
												className={`kr-archive-tab ${active ? 'kr-archive-tab--active' : ''}`}
												onClick={() => {
													soundEngine.playKeyTick();
													setActiveArchiveTab(idx);
												}}
											>
												<span className="kr-tab-dot" style={{ backgroundColor: col }} />
												<span>Round {idx + 1}</span>
											</button>
										);
									})}
								</div>

								{selectedArchiveOutcome && (
									<div className="kr-archive-panel" role="tabpanel">
										<div className="kr-archive-prompt-row">
											<div>
												<div className="kr-archive-q">{selectedArchiveOutcome.question}</div>
												<div className="kr-archive-pick">
													Your answer:{' '}
													{selectedArchiveOutcome.entry ? (
														<a href={withBase(selectedArchiveOutcome.entry.url)}>
															{selectedArchiveOutcome.entry.title} (
															{selectedArchiveOutcome.entry.roast_tier}, +
															{selectedArchiveOutcome.points} pts) ↗
														</a>
													) : (
														<span>{selectedArchiveOutcome.guessText} (+0 pts)</span>
													)}
												</div>
											</div>
										</div>

										<div className="kr-archive-grid">
											{selectedArchiveAnswers.map((ans) => {
												const isPicked = selectedArchiveOutcome.entry?.slug === ans.slug;
												const isMissedUltralight =
													!isPicked && ans.roast_tier === 'Ultralight';
												return (
													<a
														key={ans.slug}
														href={withBase(ans.url)}
														className={`kr-archive-card ${
															isPicked
																? 'kr-archive-card--picked'
																: isMissedUltralight
																? 'kr-archive-card--gem'
																: ''
														}`}
													>
														<div>
															<div className="kr-archive-card__title">{ans.title}</div>
															<div className="kr-archive-card__tier">
																{ans.roast_tier}
																{isMissedUltralight ? ' · Missed Gem' : ''}
															</div>
														</div>
														<span
															className="kr-archive-card__pts"
															style={{ color: PIP_COLORS[ans.roast_tier] }}
														>
															+{ans.roast_points}
														</span>
													</a>
												);
											})}
										</div>
									</div>
								)}
							</div>
						</section>
					)}
				</main>
			</div>

			{/* Post-Run Wiki Submission Modal */}
			{submitModalOpen && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label="Submit entry to Specialty Coffee Compendium"
					className="kr-modal-backdrop"
					onClick={(e) => {
						if (e.target === e.currentTarget) setSubmitModalOpen(false);
					}}
				>
					<div className="kr-glass-modal">
						<div className="kr-modal-head">
							<strong>Submit Term to Compendium</strong>
							<button
								type="button"
								className="kr-secondary-btn kr-secondary-btn--sm"
								onClick={() => setSubmitModalOpen(false)}
							>
								Close
							</button>
						</div>
						<div className="kr-modal-body">
							<p>Copy or email this formatted YAML draft to nominate it for the wiki:</p>
							<textarea
								className="kr-modal-textarea"
								rows={10}
								value={submitDraft}
								onChange={(e) => setSubmitDraft(e.target.value)}
							/>
							<div className="kr-modal-actions">
								<button
									type="button"
									className="kr-secondary-btn"
									onClick={async () => {
										try {
											await navigator.clipboard.writeText(submitDraft);
											setCopiedDraft(true);
											window.setTimeout(() => setCopiedDraft(false), 1800);
										} catch {
											// ignore
										}
									}}
								>
									{copiedDraft ? 'Copied!' : 'Copy YAML'}
								</button>
								<a
									href={`mailto:compendium@cremalion.coffee?subject=${encodeURIComponent(
										'[Cremalion Archive Submission]'
									)}&body=${encodeURIComponent(submitDraft)}`}
									className="kr-primary-btn"
								>
									Email Entry
								</a>
							</div>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
