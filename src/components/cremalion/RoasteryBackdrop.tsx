import { withBase } from '../../lib/url';

export interface RoasteryZoneInfo {
	floor: 1 | 2 | 3 | 4;
	name: string;
	shortName: string;
	rangeLabel: string;
	agtronNote: string;
	imagePath: string;
}

export const ROASTERY_ZONES: RoasteryZoneInfo[] = [
	{
		floor: 1,
		name: 'Coal Bunker Basement',
		shortName: 'F1 // COAL BUNKER',
		rangeLabel: '0–99 PTS',
		agtronNote: 'Agtron < 40',
		imagePath: '/art/zone-1-bunker.png',
	},
	{
		floor: 2,
		name: 'Sample Roasting Lab',
		shortName: 'F2 // SAMPLE LAB',
		rangeLabel: '100–249 PTS',
		agtronNote: 'Agtron 45–65',
		imagePath: '/art/zone-2-roastlab.png',
	},
	{
		floor: 3,
		name: 'Espresso & Cupping Bar',
		shortName: 'F3 // ESPRESSO BAR',
		rangeLabel: '250–374 PTS',
		agtronNote: 'Agtron 65–76',
		imagePath: '/art/zone-3-cafebar.png',
	},
	{
		floor: 4,
		name: 'Nordic Skylight Brew Loft',
		shortName: 'F4 // NORDIC LOFT',
		rangeLabel: '375–500 PTS',
		agtronNote: 'Agtron 78–92',
		imagePath: '/art/zone-4-loft.png',
	},
];

export function getRoasteryZone(score: number): RoasteryZoneInfo {
	if (score >= 375) return ROASTERY_ZONES[3];
	if (score >= 250) return ROASTERY_ZONES[2];
	if (score >= 100) return ROASTERY_ZONES[1];
	return ROASTERY_ZONES[0];
}

const STEAM_WISPS = [
	{ left: '18%', bottom: '22%', delay: '0s', dur: '5.5s', size: 6 },
	{ left: '31%', bottom: '28%', delay: '1.6s', dur: '6.2s', size: 5 },
	{ left: '54%', bottom: '24%', delay: '0.8s', dur: '5.8s', size: 6 },
	{ left: '68%', bottom: '26%', delay: '2.4s', dur: '6.4s', size: 5 },
	{ left: '81%', bottom: '21%', delay: '1.1s', dur: '5.2s', size: 6 },
];

const DUST_MOTES = [
	{ left: '14%', top: '22%', delay: '0s', dur: '8s' },
	{ left: '22%', top: '42%', delay: '1.4s', dur: '9.5s' },
	{ left: '29%', top: '31%', delay: '2.8s', dur: '7.8s' },
	{ left: '38%', top: '54%', delay: '0.7s', dur: '8.8s' },
	{ left: '47%', top: '26%', delay: '3.2s', dur: '9.2s' },
	{ left: '59%', top: '48%', delay: '1.9s', dur: '8.4s' },
	{ left: '67%', top: '29%', delay: '4.1s', dur: '9.6s' },
	{ left: '76%', top: '38%', delay: '0.4s', dur: '8.1s' },
	{ left: '84%', top: '52%', delay: '2.5s', dur: '9.0s' },
	{ left: '91%', top: '25%', delay: '3.6s', dur: '7.6s' },
];

interface Props {
	score: number;
}

/**
 * Full-screen pixel-art Cafe-Roastery background with 0.8s crossfades,
 * 14s subtle camera drift, and lightweight ambient pixel particles.
 */
export function RoasteryBackdrop({ score }: Props) {
	const activeZone = getRoasteryZone(score);
	const showDustMotes = activeZone.floor >= 3;
	const showEmberGlow = activeZone.floor <= 2;

	return (
		<>
			<div
				className="roastery-viewport"
				aria-hidden="true"
				data-zone={activeZone.floor}
				data-zone-name={activeZone.name}
			>
				{/* 4 Layered Zone Plates with 0.8s crossfade + 14s subtle drift */}
				<div className="roastery-drift-layer">
					{ROASTERY_ZONES.map((zone) => {
						const isActive = zone.floor === activeZone.floor;
						return (
							<img
								key={zone.floor}
								src={withBase(zone.imagePath)}
								alt=""
								className={`roastery-bg-plate ${isActive ? 'roastery-bg-plate--active' : ''}`}
								loading="eager"
								decoding="async"
							/>
						);
					})}
				</div>

				{/* Contrast Scrim for crisp console readability */}
				<div className="roastery-scrim" />

				{/* Lightweight Transparent Pixel-Particle Overlay */}
				<div className="roastery-particles">
					{/* Warm flickering lamp / ember glow */}
					<div
						className={`roastery-glow ${
							showEmberGlow ? 'roastery-glow--ember' : 'roastery-glow--lamp'
						}`}
					/>

					{/* Gently rising pixel steam wisps */}
					{STEAM_WISPS.map((w, i) => (
						<span
							key={`steam-${i}`}
							className="pixel-steam-wisp"
							style={{
								left: w.left,
								bottom: w.bottom,
								width: `${w.size}px`,
								height: `${w.size}px`,
								animationDelay: w.delay,
								animationDuration: w.dur,
							}}
						/>
					))}

					{/* Floating golden dust motes in Zone 3 & Zone 4 */}
					{showDustMotes &&
						DUST_MOTES.map((m, i) => (
							<span
								key={`mote-${i}`}
								className="pixel-dust-mote"
								style={{
									left: m.left,
									top: m.top,
									animationDelay: m.delay,
									animationDuration: m.dur,
								}}
							/>
						))}
				</div>
			</div>

			{/* Subtle Vertical Roastery Floor / Agtron Gauge pinned on right edge */}
			<aside
				className="roastery-gauge"
				aria-label="Roastery Floor and Agtron Zone Gauge"
			>
				<div className="roastery-gauge__title">FLOOR</div>
				{[...ROASTERY_ZONES].reverse().map((zone) => {
					const active = zone.floor === activeZone.floor;
					const unlocked =
						score >=
						(zone.floor === 1 ? 0 : zone.floor === 2 ? 100 : zone.floor === 3 ? 250 : 375);
					return (
						<div
							key={zone.floor}
							className={`roastery-gauge__step ${
								active ? 'roastery-gauge__step--active' : ''
							} ${unlocked ? 'roastery-gauge__step--unlocked' : ''}`}
							title={`${zone.name} (${zone.rangeLabel})`}
						>
							<span className="roastery-gauge__fl">F{zone.floor}</span>
							<span className="roastery-gauge__meta">{zone.agtronNote}</span>
						</div>
					);
				})}
			</aside>
		</>
	);
}
