import React, { useEffect, useMemo, useRef, useState } from 'react';
import rawPool from '../../data/cremalion-pool.json';
import {
	CATEGORY_META,
	getRoastProfileTitle,
	ROAST_TIERS,
	type RoastTier,
} from '../../lib/coffeeMeta';
import {
	getPromptSuggestions,
	matchGuessForPrompt,
	type CremalionPoolData,
	type PoolEntry,
} from '../../lib/cremalionMatcher';
import { soundEngine } from '../../lib/soundEngine';
import { withBase } from '../../lib/url';
import { PixelBean } from '../PixelBean';
import { PixelSprite } from '../PixelSprite';

const pool = rawPool as unknown as CremalionPoolData;

interface RoundOutcome {
	promptId: string;
	question: string;
	guessText: string;
	entry: PoolEntry | null;
	points: number;
	skipped?: boolean;
}

function tierToMeterPercent(tier: RoastTier): number {
	switch (tier) {
		case 'Coal':
			return 12;
		case 'French / Vienna':
			return 24;
		case 'Full City':
			return 44;
		case 'City':
			return 64;
		case 'Nordic':
			return 84;
		case 'Ultralight':
			return 100;
	}
}

function tierToColor(tier: RoastTier): string {
	return ROAST_TIERS[tier]?.color || '#d96b27';
}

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
	const [casualMode, setCasualMode] = useState(true);
	const [muted, setMuted] = useState(false);
	const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
	const [outcomes, setOutcomes] = useState<RoundOutcome[]>([]);
	const [currentResult, setCurrentResult] = useState<RoundOutcome | null>(null);
	const [feedbackNotice, setFeedbackNotice] = useState<{
		type: 'wrong_prompt' | 'unverified';
		message: string;
		wrongEntry?: PoolEntry;
		query?: string;
	} | null>(null);
	const [copiedShare, setCopiedShare] = useState(false);
	const [submitModalOpen, setSubmitModalOpen] = useState(false);
	const [submitDraft, setSubmitDraft] = useState('');
	const [copiedDraft, setCopiedDraft] = useState(false);

	const inputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		setMuted(soundEngine.isMuted());
	}, []);

	const isFinished = outcomes.length === prompts.length && currentResult === null;
	const currentPrompt = prompts[roundIndex];

	const totalScore = useMemo(
		() => outcomes.reduce((sum, item) => sum + item.points, 0),
		[outcomes]
	);

	const activeDisplayTier: RoastTier = useMemo(() => {
		if (currentResult?.entry) return currentResult.entry.roast_tier;
		const scored = outcomes.filter((o) => o.entry !== null);
		if (scored.length === 0) return 'Full City';
		const avg = totalScore / scored.length;
		if (avg >= 90) return 'Ultralight';
		if (avg >= 72) return 'Nordic';
		if (avg >= 45) return 'City';
		if (avg >= 22) return 'Full City';
		if (avg >= 13) return 'French / Vienna';
		return 'Coal';
	}, [currentResult, outcomes, totalScore]);

	const suggestions = useMemo(() => {
		if (!casualMode || !currentPrompt || currentResult || isFinished) return [];
		return getPromptSuggestions(input, currentPrompt.id, entries);
	}, [casualMode, currentPrompt, currentResult, isFinished, input, entries]);

	const toggleMute = () => {
		const next = !muted;
		soundEngine.setMuted(next);
		setMuted(next);
		if (!next) soundEngine.playKeyTick();
	};

	const openSubmitWikiModal = (term: string) => {
		const slugBase =
			term
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-|-$/g, '') || 'new-entry';
		const yaml = `---
title: "${term}"
description: "Community-submitted specialty coffee entry for Cremalion."
category: "varietals"
roast_tier: "Nordic"
roast_points: 85
aliases: ["${term}"]
prompts: ["${currentPrompt?.id || 'varietal'}"]
specs:
  Origin: "TBD"
  Profile: "TBD"
---

## Field Notes
Suggested addition from Cremalion player run (${slugBase}).
`;
		setSubmitDraft(yaml);
		setCopiedDraft(false);
		setSubmitModalOpen(true);
	};

	const submitGuessText = (rawTerm: string) => {
		if (!currentPrompt || currentResult || isFinished) return;
		const trimmed = rawTerm.trim();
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
			setFeedbackNotice(null);
			setCurrentResult(outcome);
			setOutcomes((prev) => [...prev, outcome]);
			setActiveSuggestionIdx(-1);
			return;
		}

		if (match.status === 'wrong_prompt') {
			soundEngine.playMissBlip();
			setFeedbackNotice({
				type: 'wrong_prompt',
				message: `"${match.entry.title}" is in the compendium under ${CATEGORY_META[match.entry.category].label}, but it doesn't answer this prompt. Try another!`,
				wrongEntry: match.entry,
			});
			return;
		}

		soundEngine.playMissBlip();
		setFeedbackNotice({
			type: 'unverified',
			message: `"${trimmed}" isn't indexed in the Cremalion Compendium yet.`,
			query: trimmed,
		});
	};

	const handleFormSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (activeSuggestionIdx >= 0 && suggestions[activeSuggestionIdx]) {
			const picked = suggestions[activeSuggestionIdx].title;
			setInput(picked);
			submitGuessText(picked);
			return;
		}
		submitGuessText(input);
	};

	const handleSkipRound = () => {
		if (!currentPrompt || currentResult || isFinished) return;
		const outcome: RoundOutcome = {
			promptId: currentPrompt.id,
			question: currentPrompt.question,
			guessText: '(Skipped)',
			entry: null,
			points: 0,
			skipped: true,
		};
		soundEngine.playMissBlip();
		setFeedbackNotice(null);
		setCurrentResult(outcome);
		setOutcomes((prev) => [...prev, outcome]);
	};

	const handleNextPrompt = () => {
		soundEngine.playKeyTick();
		setCurrentResult(null);
		setFeedbackNotice(null);
		setInput('');
		setActiveSuggestionIdx(-1);

		if (roundIndex + 1 >= prompts.length) {
			soundEngine.playVictoryFanfare();
		} else {
			setRoundIndex((i) => i + 1);
			setTimeout(() => inputRef.current?.focus(), 20);
		}
	};

	const handleRestart = () => {
		soundEngine.playKeyTick();
		setRoundIndex(0);
		setInput('');
		setOutcomes([]);
		setCurrentResult(null);
		setFeedbackNotice(null);
		setCopiedShare(false);
		setActiveSuggestionIdx(-1);
		setTimeout(() => inputRef.current?.focus(), 20);
	};

	const shareGridString = useMemo(() => {
		const emojis = outcomes
			.map((o) => (o.entry ? ROAST_TIERS[o.entry.roast_tier].emoji : '✖️'))
			.join(' ');
		return `CREMALION #01 — ${totalScore}/500 | ${emojis}`;
	}, [outcomes, totalScore]);

	const copyShareGrid = async () => {
		soundEngine.playKeyTick();
		const text = `${shareGridString}\nPlay the 16-bit specialty coffee trivia compendium!`;
		try {
			await navigator.clipboard.writeText(text);
			setCopiedShare(true);
			setTimeout(() => setCopiedShare(false), 2200);
		} catch {
			// Fallback: ignore if clipboard unavailable
		}
	};

	const profile = getRoastProfileTitle(totalScore);
	const agtronFillPercent = isFinished
		? Math.min(100, Math.max(8, Math.round((totalScore / 500) * 100)))
		: tierToMeterPercent(activeDisplayTier);

	return (
		<div className="cremalion-shell">
			{/* Top Arcade Controls & HUD */}
			<div
				style={{
					display: 'flex',
					flexWrap: 'wrap',
					alignItems: 'center',
					justifyContent: 'space-between',
					gap: '0.75rem',
					marginBottom: '1rem',
				}}
			>
				<div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
					<span className="tier-badge tier-badge--nordic">WEEKLY RUN #01</span>
					<button
						type="button"
						className={`pixel-btn pixel-btn--sm ${
							casualMode ? 'pixel-btn--teal' : 'pixel-btn--secondary'
						}`}
						onClick={() => {
							soundEngine.playKeyTick();
							setCasualMode((m) => !m);
						}}
						title="Toggle autocomplete wiki hints"
					>
						{casualMode ? 'MODE: CASUAL (HINTS ON)' : 'MODE: HARDCORE BLIND'}
					</button>
					<button
						type="button"
						className="pixel-btn pixel-btn--secondary pixel-btn--sm"
						onClick={toggleMute}
						aria-pressed={muted}
					>
						{muted ? 'SFX: MUTED' : 'SFX: 8-BIT ON'}
					</button>
				</div>

				<a href={withBase('/')} className="pixel-btn pixel-btn--secondary pixel-btn--sm">
					← BACK TO COMPENDIUM
				</a>
			</div>

			{/* HUD Grid */}
			<div className="cremalion-hud">
				<div className="cremalion-hud__cell">
					<span className="cremalion-hud__label">TOTAL SCORE</span>
					<span className="cremalion-hud__value" data-testid="cremalion-score">
						{totalScore} / 500
					</span>
				</div>
				<div className="cremalion-hud__cell">
					<span className="cremalion-hud__label">ROUND</span>
					<span className="cremalion-hud__value">
						{isFinished ? 'COMPLETE' : `${roundIndex + 1} / ${prompts.length}`}
					</span>
				</div>
				<div
					className="cremalion-hud__cell"
					style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: '0.85rem' }}
				>
					<PixelBean tier={isFinished ? profile.tier : activeDisplayTier} size={44} />
					<div style={{ flex: 1 }}>
						<div
							style={{
								display: 'flex',
								justifyContent: 'space-between',
								fontFamily: 'var(--cr-font-display)',
								fontSize: '0.66rem',
								marginBottom: '0.3rem',
							}}
						>
							<span>AGTRON ROAST THERMOMETER</span>
							<span>
								{isFinished
									? profile.tier.toUpperCase()
									: activeDisplayTier.toUpperCase()}
							</span>
						</div>
						<div className="agtron-meter" role="progressbar" aria-valuenow={agtronFillPercent} aria-valuemin={0} aria-valuemax={100}>
							<div
								className="agtron-meter__fill"
								style={{
									width: `${agtronFillPercent}%`,
									backgroundColor: tierToColor(isFinished ? profile.tier : activeDisplayTier),
								}}
							/>
						</div>
					</div>
				</div>
			</div>

			{/* 5-Round Pip Bar */}
			<div className="cremalion-pips" style={{ marginBottom: '1.15rem' }}>
				{prompts.map((p, idx) => {
					const done = outcomes[idx];
					const isCurrent = !isFinished && idx === roundIndex && !currentResult;
					return (
						<div
							key={p.id}
							className={`cremalion-pip ${isCurrent ? 'cremalion-pip--current' : ''}`}
						>
							<span>R{idx + 1}:</span>
							{done ? (
								done.entry ? (
									<span>
										{ROAST_TIERS[done.entry.roast_tier].emoji} {done.points}
									</span>
								) : (
									<span>✖️ 0</span>
								)
							) : (
								<span>{isCurrent ? '▶' : '·'}</span>
							)}
						</div>
					);
				})}
			</div>

			{/* Active Prompt or Round Reveal */}
			{!isFinished && currentPrompt && (
				<section className="cremalion-prompt-card" aria-live="polite">
					<div
						style={{
							display: 'flex',
							justifyContent: 'space-between',
							alignItems: 'center',
							flexWrap: 'wrap',
							gap: '0.5rem',
						}}
					>
						<span className="tier-badge tier-badge--full-city">
							PROMPT {roundIndex + 1} OF {prompts.length}
						</span>
						<span style={{ fontFamily: 'var(--cr-font-retro)', fontSize: '1.15rem' }}>
							GOAL: AVOID COAL (10) &amp; FRENCH/VIENNA TRAPS (15)
						</span>
					</div>

					<h2 className="cremalion-prompt-text">{currentPrompt.question}</h2>
					<p style={{ margin: '0 0 1rem', fontSize: '0.92rem', color: 'var(--cr-ink-muted)' }}>
						{currentPrompt.hint}
					</p>

					{!currentResult ? (
						<div>
							<form
								onSubmit={handleFormSubmit}
								style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}
							>
								<div style={{ flex: 1, minWidth: '220px' }}>
									<input
										ref={inputRef}
										type="text"
										className="pixel-input"
										value={input}
										placeholder={
											casualMode
												? 'Type a coffee term or pick a suggestion...'
												: 'Hardcore Blind Mode — type from memory...'
										}
										aria-label="Enter your specialty coffee answer"
										autoComplete="off"
										onChange={(e) => {
											soundEngine.playKeyTick();
											setInput(e.target.value);
											setFeedbackNotice(null);
											setActiveSuggestionIdx(-1);
										}}
										onKeyDown={(e) => {
											if (!casualMode || suggestions.length === 0) return;
											if (e.key === 'ArrowDown') {
												e.preventDefault();
												setActiveSuggestionIdx((prev) =>
													Math.min(suggestions.length - 1, prev + 1)
												);
											} else if (e.key === 'ArrowUp') {
												e.preventDefault();
												setActiveSuggestionIdx((prev) => Math.max(-1, prev - 1));
											} else if (e.key === 'Escape') {
												setActiveSuggestionIdx(-1);
											}
										}}
									/>

									{casualMode && suggestions.length > 0 && (
										<div
											className="cremalion-suggestions"
											role="listbox"
											aria-label="Matching wiki entries"
										>
											{suggestions.map((sug, idx) => (
												<button
													key={sug.slug}
													type="button"
													role="option"
													aria-selected={idx === activeSuggestionIdx}
													className={`cremalion-suggestion-btn ${
														idx === activeSuggestionIdx
															? 'cremalion-suggestion-btn--active'
															: ''
													}`}
													onClick={() => {
														setInput(sug.title);
														submitGuessText(sug.title);
													}}
												>
													<span>{sug.title}</span>
													<span
														style={{
															fontFamily: 'var(--cr-font-display)',
															fontSize: '0.64rem',
															color: 'var(--cr-ink-muted)',
														}}
													>
														{CATEGORY_META[sug.category].shortLabel}
													</span>
												</button>
											))}
										</div>
									)}
								</div>

								<button type="submit" className="pixel-btn" style={{ alignSelf: 'flex-start' }}>
									SUBMIT ROAST →
								</button>
							</form>

							{feedbackNotice && (
								<div
									className="pixel-panel pixel-panel--parchment"
									style={{ marginTop: '1rem' }}
								>
									<p style={{ margin: '0 0 0.75rem', fontWeight: 600 }}>
										{feedbackNotice.message}
									</p>
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
										{feedbackNotice.type === 'wrong_prompt' && feedbackNotice.wrongEntry && (
											<a
												href={withBase(feedbackNotice.wrongEntry.url)}
												className="pixel-btn pixel-btn--secondary pixel-btn--sm"
											>
												VIEW {feedbackNotice.wrongEntry.title.toUpperCase()} ENTRY ↗
											</a>
										)}
										{feedbackNotice.type === 'unverified' && feedbackNotice.query && (
											<button
												type="button"
												className="pixel-btn pixel-btn--teal pixel-btn--sm"
												onClick={() => openSubmitWikiModal(feedbackNotice.query!)}
											>
												✎ SUBMIT TO WIKI
											</button>
										)}
										<button
											type="button"
											className="pixel-btn pixel-btn--secondary pixel-btn--sm"
											onClick={handleSkipRound}
										>
											SKIP ROUND (0 PTS)
										</button>
									</div>
								</div>
							)}
						</div>
					) : (
						<div className="pixel-panel pixel-panel--parchment" style={{ marginTop: '0.85rem' }}>
							{currentResult.entry ? (
								<div
									style={{
										display: 'flex',
										flexWrap: 'wrap',
										gap: '1rem',
										alignItems: 'center',
										justifyContent: 'space-between',
									}}
								>
									<div style={{ display: 'flex', gap: '0.9rem', alignItems: 'center', flex: 1 }}>
										<PixelBean tier={currentResult.entry.roast_tier} size={56} />
										<div>
											<div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
												<span
													className={`tier-badge tier-badge--${currentResult.entry.roast_tier
														.toLowerCase()
														.replace(/[^a-z0-9]+/g, '-')}`}
												>
													{ROAST_TIERS[currentResult.entry.roast_tier].emoji}{' '}
													{ROAST_TIERS[currentResult.entry.roast_tier].shortLabel} // +
													{currentResult.points} PTS
												</span>
												{ROAST_TIERS[currentResult.entry.roast_tier].isTrap && (
													<span style={{ fontFamily: 'var(--cr-font-retro)', fontSize: '1.2rem', color: '#7d4b2d' }}>
														★ &quot;TOO CLEVER&quot; TRAP TRIGGERED!
													</span>
												)}
											</div>

											<h3 style={{ margin: '0.5rem 0 0.25rem' }}>
												<a href={withBase(currentResult.entry.url)}>
													{currentResult.entry.title} ↗
												</a>
											</h3>
											<p style={{ margin: 0, fontSize: '0.9rem' }}>
												{currentResult.entry.summary}
											</p>
										</div>
									</div>

									<button type="button" className="pixel-btn" onClick={handleNextPrompt}>
										{roundIndex + 1 >= prompts.length
											? 'REVEAL FINAL ROAST →'
											: 'NEXT PROMPT →'}
									</button>
								</div>
							) : (
								<div
									style={{
										display: 'flex',
										flexWrap: 'wrap',
										gap: '1rem',
										alignItems: 'center',
										justifyContent: 'space-between',
									}}
								>
									<div>
										<strong>Round Skipped — +0 PTS</strong>
										<p style={{ margin: '0.25rem 0 0', fontSize: '0.9rem' }}>
											All valid compendium answers will be revealed at the end of the run.
										</p>
									</div>
									<button type="button" className="pixel-btn" onClick={handleNextPrompt}>
										{roundIndex + 1 >= prompts.length
											? 'REVEAL FINAL ROAST →'
											: 'NEXT PROMPT →'}
									</button>
								</div>
							)}
						</div>
					)}
				</section>
			)}

			{/* Post-Game Roast Reveal & Answer Sheet */}
			{isFinished && (
				<section aria-label="Post-Game Roast Reveal">
					<div
						className="cremalion-prompt-card"
						style={{
							display: 'grid',
							gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
							gap: '1.25rem',
							alignItems: 'center',
						}}
					>
						<div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
							<PixelBean tier={profile.tier} size={68} />
							<div>
								<span
									className={`tier-badge tier-badge--${profile.tier
										.toLowerCase()
										.replace(/[^a-z0-9]+/g, '-')}`}
								>
									ROAST PROFILE UNLOCKED
								</span>
								<h2 style={{ margin: '0.45rem 0 0.25rem' }}>{profile.title}</h2>
								<div
									style={{
										fontFamily: 'var(--cr-font-retro)',
										fontSize: '2.1rem',
										lineHeight: 1,
									}}
								>
									{totalScore} / 500 PTS
								</div>
								<p style={{ margin: '0.4rem 0 0', fontSize: '0.9rem' }}>{profile.note}</p>
							</div>
						</div>

						<div className="pixel-panel pixel-panel--parchment">
							<div
								style={{
									fontFamily: 'var(--cr-font-display)',
									fontSize: '0.72rem',
									marginBottom: '0.4rem',
								}}
							>
								SHAREABLE RUN CARD
							</div>
							<pre
								style={{
									margin: '0 0 0.75rem',
									padding: '0.65rem',
									background: 'var(--cr-surface)',
									border: 'var(--cr-border)',
									fontFamily: 'var(--cr-font-body)',
									fontSize: '0.88rem',
									whiteSpace: 'pre-wrap',
								}}
							>
								{shareGridString}
							</pre>
							<div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
								<button type="button" className="pixel-btn pixel-btn--teal" onClick={copyShareGrid}>
									{copiedShare ? '✓ COPIED SHARE GRID!' : 'COPY SHARE GRID'}
								</button>
								<button
									type="button"
									className="pixel-btn pixel-btn--secondary"
									onClick={handleRestart}
								>
									↻ PLAY AGAIN
								</button>
							</div>
						</div>
					</div>

					<h2 style={{ marginTop: '1.75rem' }}>Post-Game Answer Sheet &amp; Missed Ultralight Gems</h2>
					<div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '0.85rem' }}>
						{outcomes.map((outcome, idx) => {
							const validAnswers = entries
								.filter((e) => e.prompts.includes(outcome.promptId))
								.sort((a, b) => b.roast_points - a.roast_points);

							return (
								<div key={outcome.promptId} className="pixel-panel">
									<div
										style={{
											display: 'flex',
											flexWrap: 'wrap',
											justifyContent: 'space-between',
											gap: '0.5rem',
											borderBottom: 'var(--cr-border)',
											paddingBottom: '0.6rem',
											marginBottom: '0.85rem',
										}}
									>
										<div>
											<span
												style={{
													fontFamily: 'var(--cr-font-display)',
													fontSize: '0.72rem',
													color: 'var(--cr-ink-muted)',
												}}
											>
												ROUND {idx + 1} // {outcome.question}
											</span>
											<div style={{ marginTop: '0.25rem', fontWeight: 700 }}>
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
									</div>

									<div
										style={{
											display: 'grid',
											gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
											gap: '0.55rem',
										}}
									>
										{validAnswers.map((ans) => {
											const isPlayerPick = outcome.entry?.slug === ans.slug;
											const isMissedGem =
												!isPlayerPick &&
												(ans.roast_tier === 'Ultralight' || ans.roast_tier === 'Nordic');
											const meta = ROAST_TIERS[ans.roast_tier];
											return (
												<a
													key={ans.slug}
													href={withBase(ans.url)}
													style={{
														display: 'flex',
														alignItems: 'center',
														justifyContent: 'space-between',
														gap: '0.5rem',
														padding: '0.55rem 0.7rem',
														textDecoration: 'none',
														color: 'var(--cr-ink)',
														border: isPlayerPick
															? '2px solid #2c1a12'
															: isMissedGem
															? '2px dashed #2a9d8f'
															: '1px solid #8a6c5c',
														background: isPlayerPick
															? '#f9dcc7'
															: isMissedGem
															? '#d5f2ed'
															: 'var(--cr-canvas)',
														boxShadow: isPlayerPick ? 'var(--cr-shadow-sm)' : 'none',
													}}
												>
													<span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
														<PixelSprite category={ans.category} size={20} />
														<span style={{ fontWeight: 700, fontSize: '0.88rem' }}>
															{ans.title}
															{isMissedGem && (
																<span
																	style={{
																		display: 'block',
																		fontFamily: 'var(--cr-font-display)',
																		fontSize: '0.58rem',
																		color: '#1b7a70',
																	}}
																>
																	★ MISSED {meta.shortLabel} GEM
																</span>
															)}
														</span>
													</span>
													<span
														style={{
															fontFamily: 'var(--cr-font-retro)',
															fontSize: '1.15rem',
															whiteSpace: 'nowrap',
														}}
													>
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

			{/* Unverified Guess -> Submit to Wiki Modal */}
			{submitModalOpen && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label="Submit new entry to Cremalion Wiki"
					style={{
						position: 'fixed',
						inset: 0,
						zIndex: 1000,
						background: 'rgba(44, 26, 18, 0.65)',
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center',
						padding: '1rem',
					}}
					onClick={(e) => {
						if (e.target === e.currentTarget) setSubmitModalOpen(false);
					}}
				>
					<div
						className="pixel-panel"
						style={{ maxWidth: '620px', width: '100%', padding: 0 }}
					>
						<div className="pixel-dialog__head">
							<strong style={{ fontFamily: 'var(--cr-font-display)', fontSize: '0.82rem' }}>
								SUBMIT MISSING TERM TO WIKI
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
								Copy or email this formatted YAML entry to nominate it for the next weekly
								compendium update:
							</p>
							<textarea
								className="pixel-textarea"
								rows={12}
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
											setTimeout(() => setCopiedDraft(false), 1800);
										} catch {
											// ignore
										}
									}}
								>
									{copiedDraft ? '✓ COPIED YAML!' : 'COPY YAML'}
								</button>
								<a
									href={`mailto:compendium@cremalion.coffee?subject=${encodeURIComponent(
										'[Cremalion Submission] New Coffee Entry'
									)}&body=${encodeURIComponent(submitDraft)}`}
									className="pixel-btn"
								>
									EMAIL SUBMISSION ✉
								</a>
							</div>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
