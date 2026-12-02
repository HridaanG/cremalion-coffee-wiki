import React, { useEffect, useMemo, useRef, useState } from 'react';
import rawPool from '../../data/cremalion-pool.json';
import {
	getRoastProfileTitle,
	ROAST_TIER_ORDER,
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
import { PixelSprite } from '../PixelSprite';
import { PixelBean24 } from './PixelBean24';
import { getRoasteryZone, RoasteryBackdrop } from './RoasteryBackdrop';
import { SampleJars, type SampleJarEntry } from './SampleJars';

const pool = rawPool as unknown as CremalionPoolData;

interface RoundOutcome {
	promptId: string;
	question: string;
	guessText: string;
	entry: PoolEntry | null;
	points: number;
	skipped?: boolean;
}

function buildRoastSteps(targetTier: RoastTier): RoastTier[] {
	const idx = Math.max(0, ROAST_TIER_ORDER.indexOf(targetTier));
	if (idx === 0) return ['Coal', 'Coal'];
	return ROAST_TIER_ORDER.slice(0, idx + 1);
}

function playTierPayoff(tier: RoastTier): void {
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
	const [outcomes, setOutcomes] = useState<RoundOutcome[]>([]);
	const [unmatchedTerms, setUnmatchedTerms] = useState<{ term: string; promptId: string }[]>([]);
	const [phase, setPhase] = useState<'input' | 'roasting' | 'revealed'>('input');
	const [roastVisualTier, setRoastVisualTier] = useState<RoastTier>('Coal');
	const [pendingReveal, setPendingReveal] = useState<RoundOutcome | null>(null);
	const [shakeKey, setShakeKey] = useState(0);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const [copiedShare, setCopiedShare] = useState(false);
	const [submitModalOpen, setSubmitModalOpen] = useState(false);
	const [submitDraft, setSubmitDraft] = useState('');
	const [copiedDraft, setCopiedDraft] = useState(false);

	const inputRef = useRef<HTMLInputElement>(null);
	const timersRef = useRef<number[]>([]);

	const clearTimers = () => {
		for (const id of timersRef.current) {
			window.clearTimeout(id);
			window.clearInterval(id);
		}
		timersRef.current = [];
	};

	useEffect(() => {
		setMuted(soundEngine.isMuted());
		return () => clearTimers();
	}, []);

	const isFinished = outcomes.length === prompts.length && phase === 'input';
	const currentPrompt = prompts[roundIndex];

	const totalScore = useMemo(
		() => outcomes.reduce((sum, item) => sum + item.points, 0),
		[outcomes]
	);

	const activeZone = useMemo(() => getRoasteryZone(totalScore), [totalScore]);

	const sampleJarItems: SampleJarEntry[] = useMemo(
		() =>
			outcomes.map((o, i) => ({
				round: i + 1,
				entry: o.entry,
				points: o.points,
				skipped: o.skipped,
			})),
		[outcomes]
	);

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

	const startRoastReveal = (outcome: RoundOutcome) => {
		clearTimers();
		const targetEntry = outcome.entry!;
		const steps = buildRoastSteps(targetEntry.roast_tier);
		setErrorMsg(null);
		setPendingReveal(outcome);
		setRoastVisualTier(steps[0]);
		setPhase('roasting');
		soundEngine.playRoastScan(targetEntry.roast_tier);

		const stepInterval = Math.max(180, Math.floor(1350 / steps.length));
		steps.forEach((stepTier, idx) => {
			if (idx === 0) return;
			const tId = window.setTimeout(() => {
				setRoastVisualTier(stepTier);
			}, idx * stepInterval);
			timersRef.current.push(tId);
		});

		const finishId = window.setTimeout(() => {
			setRoastVisualTier(targetEntry.roast_tier);
			playTierPayoff(targetEntry.roast_tier);
			setOutcomes((prev) => [...prev, outcome]);
			setPhase('revealed');
		}, 1600);
		timersRef.current.push(finishId);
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
			startRoastReveal(outcome);
			return;
		}

		// Blind unrecognized or wrong-prompt term: subtle shake without spoiling answers
		soundEngine.playMissBlip();
		setShakeKey((k) => k + 1);
		setErrorMsg(
			match.status === 'wrong_prompt'
				? 'Not in archive for this prompt — try another term or submit it after the run'
				: 'Not in archive — try another term or submit it after the run'
		);
		if (match.status === 'unverified') {
			setUnmatchedTerms((prev) =>
				prev.some((x) => x.term.toLowerCase() === trimmed.toLowerCase())
					? prev
					: [...prev, { term: trimmed, promptId: currentPrompt.id }]
			);
		}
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
		setPendingReveal(outcome);
		setOutcomes((prev) => [...prev, outcome]);
		setPhase('revealed');
	};

	const handleNextPrompt = () => {
		soundEngine.playKeyTick();
		setPendingReveal(null);
		setErrorMsg(null);
		setInput('');
		setPhase('input');

		if (roundIndex + 1 >= prompts.length) {
			soundEngine.playVictoryFanfare();
		} else {
			setRoundIndex((i) => i + 1);
			window.setTimeout(() => inputRef.current?.focus(), 25);
		}
	};

	const handleRestart = () => {
		clearTimers();
		soundEngine.playKeyTick();
		setRoundIndex(0);
		setInput('');
		setOutcomes([]);
		setUnmatchedTerms([]);
		setPendingReveal(null);
		setErrorMsg(null);
		setCopiedShare(false);
		setPhase('input');
		window.setTimeout(() => inputRef.current?.focus(), 25);
	};

	const shareGridString = useMemo(() => {
		const emojis = outcomes
			.map((o) => (o.entry ? ROAST_TIERS[o.entry.roast_tier].emoji : '✖️'))
			.join(' ');
		return `CREMALION #01 — ${totalScore}/500 | ${emojis} | ${activeZone.shortName}`;
	}, [outcomes, totalScore, activeZone.shortName]);

	const copyShareGrid = async () => {
		soundEngine.playKeyTick();
		const text = `${shareGridString}\nPlay blind specialty coffee trivia: ${window.location.href}`;
		try {
			await navigator.clipboard.writeText(text);
			setCopiedShare(true);
			window.setTimeout(() => setCopiedShare(false), 2200);
		} catch {
			// Ignore if clipboard blocked
		}
	};

	const profile = getRoastProfileTitle(totalScore);
	const isHighTierBurst =
		phase === 'revealed' &&
		(pendingReveal?.entry?.roast_tier === 'Nordic' ||
			pendingReveal?.entry?.roast_tier === 'Ultralight');

	return (
		<div className="cremalion-stage">
			<RoasteryBackdrop score={totalScore} />

			<div className="cremalion-foreground">
				{/* Full-Screen Arcade Top Bar */}
				<header className="arcade-topbar">
					<div className="arcade-topbar__left">
						<a href={withBase('/')} className="pixel-btn pixel-btn--secondary pixel-btn--sm">
							← Back to Wiki
						</a>
						<span className="arcade-brand-title">CREMALION</span>
						<span className="arcade-zone-pill" data-testid="roastery-zone-pill">
							{activeZone.shortName} · {activeZone.name.toUpperCase()}
						</span>
					</div>

					<div className="arcade-topbar__right">
						<div className="arcade-score-pill" data-testid="cremalion-score">
							SCORE: <strong>{totalScore}</strong> / 500
						</div>
						<button
							type="button"
							className="pixel-btn pixel-btn--secondary pixel-btn--sm"
							onClick={toggleMute}
							aria-pressed={muted}
						>
							{muted ? 'SFX: OFF' : 'SFX: 8-BIT'}
						</button>
					</div>
				</header>

				{/* Central Arcade Playfield */}
				<main className="arcade-center">
					{!isFinished && currentPrompt && (
						<section className="arcade-console" aria-live="polite">
							<div className="arcade-console__head">
								<span className="tier-badge tier-badge--full-city">
									SHOT {roundIndex + 1} OF {prompts.length}
								</span>
								<span className="arcade-console__mode">BLIND ROAST TERMINAL</span>
							</div>

							<h1 className="arcade-prompt">{currentPrompt.question}</h1>
							<p className="arcade-hint">{currentPrompt.hint}</p>

							{phase === 'input' && (
								<div key={shakeKey} className={errorMsg ? 'cr-shake' : ''}>
									<form onSubmit={handleFormSubmit} className="arcade-terminal-form">
										<div className="arcade-terminal-input-wrap">
											<span className="arcade-terminal-caret" aria-hidden="true">
												&gt;_
											</span>
											<input
												ref={inputRef}
												type="text"
												className="arcade-terminal-input"
												value={input}
												placeholder="Type from memory..."
												aria-label="Enter specialty coffee answer from memory"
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
										</div>
										<button type="submit" className="pixel-btn">
											PULL SHOT
										</button>
									</form>

									{errorMsg && (
										<div className="arcade-error-banner" role="alert">
											<span>{errorMsg}</span>
											<button
												type="button"
												className="pixel-btn pixel-btn--secondary pixel-btn--sm"
												onClick={handleSkipRound}
											>
												SKIP SHOT →
											</button>
										</div>
									)}
								</div>
							)}

							{/* 1.6s Roast & Scan Sequence + Tier Reveal */}
							{(phase === 'roasting' || phase === 'revealed') && pendingReveal && (
								<div className="roast-reveal-stage">
									{pendingReveal.entry ? (
										<div className="roast-reveal-grid">
											{/* Drum Roaster + 24x24 Bean Visualizer */}
											<div
												className={`roast-drum-box ${
													isHighTierBurst ? 'roast-drum-box--burst' : ''
												}`}
											>
												<PixelBean24
													tier={roastVisualTier}
													size={96}
													roasting={phase === 'roasting'}
													burst={isHighTierBurst}
												/>

												{/* Spinning drum paddles & gas flames SVG */}
												<svg
													viewBox="0 0 96 28"
													width="144"
													height="42"
													shapeRendering="crispEdges"
													className="pixel-svg"
													aria-hidden="true"
												>
													<rect x="8" y="2" width="80" height="16" fill="#2c1a12" />
													<rect x="12" y="4" width="72" height="12" fill="#4a2f22" />
													{/* Spinning paddles */}
													<g
														className={
															phase === 'roasting'
																? 'drum-paddles drum-paddles--spinning'
																: 'drum-paddles'
														}
													>
														<rect x="20" y="6" width="8" height="8" fill="#d96b27" />
														<rect x="44" y="6" width="8" height="8" fill="#e6a82e" />
														<rect x="68" y="6" width="8" height="8" fill="#d96b27" />
													</g>
													{/* Flickering burner flames */}
													{[18, 32, 46, 60, 74].map((fx, i) => (
														<g key={`fl-${i}`} className="roastery-flame">
															<rect x={fx} y="20" width="6" height="5" fill="#2a9d8f" />
															<rect x={fx + 1} y="18" width="4" height="4" fill="#ffd166" />
														</g>
													))}
												</svg>

												<div className="roast-scan-readout">
													{phase === 'roasting'
														? `ROASTING & SCANNING... [${roastVisualTier.toUpperCase()}]`
														: `${ROAST_TIERS[pendingReveal.entry.roast_tier].agtron} LOCKED`}
												</div>
											</div>

											{/* Revealed Card Copy */}
											<div className="roast-reveal-info">
												{phase === 'roasting' ? (
													<div>
														<span className="tier-badge tier-badge--full-city">
															ANALYZING SAMPLE...
														</span>
														<h2 style={{ margin: '0.65rem 0 0.35rem' }}>
															Evaluating &ldquo;{pendingReveal.guessText}&rdquo;
														</h2>
														<p style={{ margin: 0 }}>
															Spinning sample drum, measuring Agtron reflectance, and
															mapping roast tier...
														</p>
													</div>
												) : (
													<div>
														<div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
															<span
																className={`tier-badge tier-badge--${pendingReveal.entry.roast_tier
																	.toLowerCase()
																	.replace(/[^a-z0-9]+/g, '-')}`}
															>
																{ROAST_TIERS[pendingReveal.entry.roast_tier].emoji}{' '}
																{ROAST_TIERS[pendingReveal.entry.roast_tier].shortLabel} // +
																{pendingReveal.points} PTS
															</span>
															{ROAST_TIERS[pendingReveal.entry.roast_tier].isTrap && (
																<span className="arcade-trap-note">
																	★ &quot;TOO CLEVER&quot; TRAP!
																</span>
															)}
															{(pendingReveal.entry.roast_tier === 'Nordic' ||
																pendingReveal.entry.roast_tier === 'Ultralight') && (
																<span className="arcade-gem-note">
																	★ HIGH-AGTRON GEM!
																</span>
															)}
														</div>

														<h2 style={{ margin: '0.6rem 0 0.25rem' }}>
															<a href={withBase(pendingReveal.entry.url)}>
																{pendingReveal.entry.title} ↗
															</a>
														</h2>
														<p style={{ margin: '0 0 0.9rem', fontSize: '0.92rem' }}>
															{pendingReveal.entry.summary}
														</p>

														<button
															type="button"
															className="pixel-btn"
															onClick={handleNextPrompt}
														>
															{roundIndex + 1 >= prompts.length
																? 'OPEN CUPPING SHEET →'
																: 'NEXT PROMPT →'}
														</button>
													</div>
												)}
											</div>
										</div>
									) : (
										<div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
											<div>
												<span className="tier-badge tier-badge--coal">EMPTY JAR // +0 PTS</span>
												<h2 style={{ margin: '0.5rem 0 0.25rem' }}>Shot Skipped</h2>
												<p style={{ margin: 0, fontSize: '0.92rem' }}>
													All valid archive answers will appear on your Post-Game Cupping Sheet.
												</p>
											</div>
											<button type="button" className="pixel-btn" onClick={handleNextPrompt}>
												{roundIndex + 1 >= prompts.length
													? 'OPEN CUPPING SHEET →'
													: 'NEXT PROMPT →'}
											</button>
										</div>
									)}
								</div>
							)}
						</section>
					)}

					{/* Post-Game Cupping Sheet */}
					{isFinished && (
						<section className="cupping-sheet" aria-label="Post-Game Cupping Sheet">
							<div className="cupping-sheet__hero">
								<div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
									<PixelBean24 tier={profile.tier} size={88} burst={profile.tier === 'Ultralight' || profile.tier === 'Nordic'} />
									<div>
										<span
											className={`tier-badge tier-badge--${profile.tier
												.toLowerCase()
												.replace(/[^a-z0-9]+/g, '-')}`}
										>
											CUPPING SHEET // {activeZone.shortName}
										</span>
										<h1 style={{ margin: '0.45rem 0 0.2rem', fontSize: 'clamp(1.3rem, 2.5vw, 1.85rem)' }}>
											{profile.title}
										</h1>
										<div style={{ fontFamily: 'var(--cr-font-retro)', fontSize: '2.1rem', lineHeight: 1 }}>
											{totalScore} / 500 PTS
										</div>
										<p style={{ margin: '0.35rem 0 0', fontSize: '0.9rem' }}>
											{profile.note}
										</p>
									</div>
								</div>

								<div className="pixel-panel pixel-panel--parchment" style={{ minWidth: '250px' }}>
									<div style={{ fontFamily: 'var(--cr-font-display)', fontSize: '0.7rem', marginBottom: '0.4rem' }}>
										SHAREABLE ROAST GRID
									</div>
									<pre className="cupping-share-pre">{shareGridString}</pre>
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
										<button
											type="button"
											className="pixel-btn pixel-btn--teal pixel-btn--sm"
											onClick={copyShareGrid}
										>
											{copiedShare ? '✓ COPIED SHARE GRID!' : 'Copy Share Grid'}
										</button>
										<button
											type="button"
											className="pixel-btn pixel-btn--secondary pixel-btn--sm"
											onClick={handleRestart}
										>
											↻ PLAY AGAIN
										</button>
									</div>
								</div>
							</div>

							{unmatchedTerms.length > 0 && (
								<div className="pixel-panel pixel-panel--parchment" style={{ marginBottom: '1rem' }}>
									<strong style={{ fontFamily: 'var(--cr-font-display)', fontSize: '0.76rem' }}>
										UNINDEXED TERMS YOU ENTERED
									</strong>
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.55rem' }}>
										{unmatchedTerms.map((item) => (
											<button
												key={item.term}
												type="button"
												className="pixel-btn pixel-btn--secondary pixel-btn--sm"
												onClick={() => openSubmitModal(item.term, item.promptId)}
											>
												✎ Submit &ldquo;{item.term}&rdquo; to Wiki
											</button>
										))}
									</div>
								</div>
							)}

							<h2 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem' }}>
								Full Answer Sheet &amp; Missed Ultralight Gems
							</h2>

							<div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
								{outcomes.map((outcome, idx) => {
									const validAnswers = entries
										.filter((e) => e.prompts.includes(outcome.promptId))
										.sort((a, b) => b.roast_points - a.roast_points);

									return (
										<div key={outcome.promptId} className="pixel-panel">
											<div className="cupping-round-head">
												<span className="cupping-round-q">
													SHOT {idx + 1} // {outcome.question}
												</span>
												<div style={{ fontWeight: 700, marginTop: '0.2rem' }}>
													Your Pick:{' '}
													{outcome.entry ? (
														<a href={withBase(outcome.entry.url)}>
															{outcome.entry.title} ({outcome.entry.roast_tier}, +{outcome.points} pts) ↗
														</a>
													) : (
														<span>{outcome.guessText} (+0 pts)</span>
													)}
												</div>
											</div>

											<div className="cupping-answers-grid">
												{validAnswers.map((ans) => {
													const isPlayerPick = outcome.entry?.slug === ans.slug;
													const isMissedUltralight =
														!isPlayerPick && ans.roast_tier === 'Ultralight';
													const isMissedNordic =
														!isPlayerPick && ans.roast_tier === 'Nordic';
													const meta = ROAST_TIERS[ans.roast_tier];
													return (
														<a
															key={ans.slug}
															href={withBase(ans.url)}
															className={`cupping-answer-card ${
																isPlayerPick
																	? 'cupping-answer-card--picked'
																	: isMissedUltralight
																	? 'cupping-answer-card--gem'
																	: ''
															}`}
														>
															<span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
																<PixelSprite category={ans.category} size={20} />
																<span>
																	<strong>{ans.title}</strong>
																	{isMissedUltralight && (
																		<span className="cupping-gem-tag">
																			★ MISSED ULTRALIGHT GEM
																		</span>
																	)}
																	{isMissedNordic && (
																		<span className="cupping-nordic-tag">
																			★ MISSED NORDIC GEM
																		</span>
																	)}
																</span>
															</span>
															<span className="cupping-pts-tag">
																{meta.emoji} {ans.roast_points}
															</span>
														</a>
													);
												})}
											</div>
										</div>
									);
								})}
							</div>
						</section>
					)}
				</main>

				{/* Bottom 5 Sample Jars Bar */}
				<footer className="arcade-bottom-jars">
					<SampleJars items={sampleJarItems} currentRound={roundIndex} totalRounds={prompts.length} />
				</footer>
			</div>

			{/* Post-Run Wiki Submission Modal */}
			{submitModalOpen && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label="Submit entry to Specialty Coffee Compendium"
					className="arcade-modal-backdrop"
					onClick={(e) => {
						if (e.target === e.currentTarget) setSubmitModalOpen(false);
					}}
				>
					<div className="pixel-panel" style={{ maxWidth: '620px', width: '100%', padding: 0 }}>
						<div className="pixel-dialog__head">
							<strong style={{ fontFamily: 'var(--cr-font-display)', fontSize: '0.82rem' }}>
								SUBMIT MISSING TERM TO ARCHIVE
							</strong>
							<button
								type="button"
								className="pixel-btn pixel-btn--secondary pixel-btn--sm"
								onClick={() => setSubmitModalOpen(false)}
							>
								✕ CLOSE
							</button>
						</div>
						<div className="pixel-dialog__body">
							<p style={{ margin: 0, fontSize: '0.9rem' }}>
								Copy or email this YAML entry to propose adding it to the Specialty Coffee
								Compendium:
							</p>
							<textarea
								className="pixel-textarea"
								rows={11}
								value={submitDraft}
								onChange={(e) => setSubmitDraft(e.target.value)}
							/>
							<div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', justifyContent: 'flex-end' }}>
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
									{copiedDraft ? '✓ COPIED YAML!' : 'COPY YAML'}
								</button>
								<a
									href={`mailto:compendium@cremalion.coffee?subject=${encodeURIComponent(
										'[Cremalion Archive Submission]'
									)}&body=${encodeURIComponent(submitDraft)}`}
									className="pixel-btn"
								>
									EMAIL ENTRY ✉
								</a>
							</div>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
