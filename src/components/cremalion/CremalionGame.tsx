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
import { AgtronDial } from './AgtronDial';
import { CremalionMascot, type MascotMood } from './CremalionMascot';
import { CuppingBowlPip } from './CuppingBowlPip';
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
	const [dialPreviewTier, setDialPreviewTier] = useState<RoastTier | null>(null);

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
				points: 0,
				timedOut: true,
			};
			soundEngine.playMissBlip();
			setErrorMsg(null);
			setDialPreviewTier(null);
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
		setDialPreviewTier(null);
		setActiveOutcome(outcome);
		setOutcomes((prev) => [...prev, outcome]);
		setPhase('revealed');
	};

	const handleNextPrompt = () => {
		soundEngine.playKeyTick();
		setActiveOutcome(null);
		setErrorMsg(null);
		setWrongFlash(false);
		setDialPreviewTier(null);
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
		setDialPreviewTier(null);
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

	const activeDialTier =
		phase === 'revealed' && activeOutcome?.entry ? activeOutcome.entry.roast_tier : null;

	return (
		<div className="cremalion-stage not-content">
			<RoasteryBackdrop score={totalScore} />

			<div className="rc-foreground">
				{/* Whisper-Minimal Corner HUD Plates: leaves upper & middle 80%+ completely open */}
				<header className="rc-top-corners" aria-label="Game corner telemetry">
					<div className="rc-corner-plate">
						<a href={withBase('/')} className="rc-back-link">
							← ARCHIVE
						</a>
						<span className="rc-wordmark">CREMALION</span>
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
							{/* Mascot standing cleanly in the roastery scene on the console's brass ledge */}
							<div className="rc-mascot-perch">
								<CremalionMascot mood={mascotMood} tier={mascotTier} size={96} />
							</div>

							<section className="rc-console" aria-live="polite">
								{/* Brass Ledge: 5 Physical Cupping Bowls + Round Counter & Zen Switch */}
								<div className="rc-console-ledge">
									<div className="rc-bowls-rack" aria-label="Cupping bowl round progress">
										{prompts.map((p, idx) => {
											const done = outcomes[idx];
											const isCurrent = idx === roundIndex && phase === 'input';
											const tooltip = done?.entry
												? `${done.entry.title} (${done.entry.roast_tier}, +${done.points} pts)`
												: done
												? `${done.guessText} (+0 pts)`
												: p.question;

											return (
												<CuppingBowlPip
													key={p.id}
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
										<span>SAMPLE {roundIndex + 1} OF {prompts.length}</span>
										<button
											type="button"
											className={`rc-zen-btn ${zenMode ? 'rc-zen-btn--active' : ''}`}
											onClick={() => {
												soundEngine.playKeyTick();
												setZenMode((z) => !z);
											}}
											aria-pressed={zenMode}
										>
											{zenMode ? 'ZEN: ON' : 'ZEN MODE'}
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
															? 'Timer paused (Zen calibration)'
															: `${(timeLeftMs / 1000).toFixed(1)}s remaining`}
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
																	<a href={withBase(activeOutcome.entry.url)}>
																		{activeOutcome.entry.title} ↗
																	</a>
																</h2>
																<p className="rc-reveal-summary">{activeOutcome.entry.summary}</p>
															</div>
															<button
																type="button"
																className="pixel-btn"
																onClick={handleNextPrompt}
															>
																{roundIndex + 1 >= prompts.length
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
																	Indexed compendium entries for this prompt unlock on your
																	Post-Run Cupping Ledger.
																</p>
															</div>
															<button
																type="button"
																className="pixel-btn"
																onClick={handleNextPrompt}
															>
																{roundIndex + 1 >= prompts.length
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
										FINAL CUPPING LEDGER · {activeZone.pillLabel.toUpperCase()}
									</div>
									<h1 className="rc-recap-rank">{profile.title}</h1>
									<div className="rc-recap-score">
										{totalScore} <span>/ 500 PTS</span>
									</div>
									<p className="rc-recap-note">{profile.note}</p>

									<div className="rc-recap-bowls" aria-label="5-round cupping summary">
										{outcomes.map((o, idx) => (
											<span key={o.promptId} className="rc-recap-bowl-chip">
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
										<button type="button" className="pixel-btn pixel-btn--teal" onClick={copyShareGrid}>
											{copiedShare ? 'COPIED SCORE GRID' : 'COPY SCORE GRID'}
										</button>
										<button type="button" className="pixel-btn pixel-btn--secondary" onClick={handleRestart}>
											PULL NEW FLIGHT
										</button>
									</div>
								</div>
							</div>

							{unmatchedTerms.length > 0 && (
								<div className="rc-unmatched-strip">
									<span>Unindexed specimens from your run:</span>
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
										{unmatchedTerms.map((item) => (
											<button
												key={item.term}
												type="button"
												className="pixel-btn pixel-btn--secondary pixel-btn--sm"
												onClick={() => openSubmitModal(item.term, item.promptId)}
											>
												PROPOSE &ldquo;{item.term}&rdquo;
											</button>
										))}
									</div>
								</div>
							)}

							<div className="rc-archive-tabs" role="tablist" aria-label="Answer Archive by Round">
								{outcomes.map((o, idx) => (
									<button
										key={o.promptId}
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
											<a href={withBase(selectedArchiveOutcome.entry.url)}>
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
													className={`rc-archive-row ${
														isPicked
															? 'rc-archive-row--picked'
															: isMissedGem
															? 'rc-archive-row--gem'
															: ''
													}`}
												>
													<div>
														<div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{ans.title}</div>
														<div
															style={{
																fontFamily: 'var(--cr-font-mono)',
																fontSize: '0.68rem',
																color: 'var(--cr-ink-muted)',
															}}
														>
															{ans.roast_tier}
															{isMissedGem ? ' · MISSED GEM' : ''}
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

			{submitModalOpen && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label="Submit specimen to Specialty Coffee Compendium"
					style={{
						position: 'fixed',
						inset: 0,
						zIndex: 1000,
						background: 'rgba(24, 16, 12, 0.72)',
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center',
						padding: '1rem',
					}}
					onClick={(e) => {
						if (e.target === e.currentTarget) setSubmitModalOpen(false);
					}}
				>
					<div className="pixel-dialog" style={{ display: 'block', position: 'static', margin: 0 }}>
						<div className="pixel-dialog__head">
							<strong style={{ fontFamily: 'var(--cr-font-mono)', fontSize: '0.78rem' }}>
								PROPOSE SPECIMEN TO ARCHIVE
							</strong>
							<button
								type="button"
								className="pixel-btn pixel-btn--secondary pixel-btn--sm"
								onClick={() => setSubmitModalOpen(false)}
							>
								CLOSE
							</button>
						</div>
						<div className="pixel-dialog__body">
							<p style={{ margin: 0, fontSize: '0.86rem' }}>
								Copy or dispatch this formatted field dossier draft:
							</p>
							<textarea
								className="pixel-textarea"
								rows={10}
								value={submitDraft}
								onChange={(e) => setSubmitDraft(e.target.value)}
							/>
							<div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
								<button
									type="button"
									className="pixel-btn pixel-btn--secondary"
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
									{copiedDraft ? 'COPIED SLIP' : 'COPY DRAFT'}
								</button>
								<a
									href={`mailto:compendium@cremalion.coffee?subject=${encodeURIComponent(
										'[Cremalion Archive Submission]'
									)}&body=${encodeURIComponent(submitDraft)}`}
									className="pixel-btn"
								>
									EMAIL DRAFT →
								</a>
							</div>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
