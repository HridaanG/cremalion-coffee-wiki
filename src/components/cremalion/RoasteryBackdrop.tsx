import { withBase } from '../../lib/url';

export interface RoasteryZoneInfo {
	floor: 1 | 2 | 3 | 4;
	name: string;
	shortName: string;
	pillLabel: string;
	rangeLabel: string;
	agtronNote: string;
	imagePath: string;
}

export const ROASTERY_ZONES: RoasteryZoneInfo[] = [
	{
		floor: 1,
		name: 'Coal Bunker Basement',
		shortName: 'F1 // COAL BUNKER',
		pillLabel: 'F1 · Coal Bunker',
		rangeLabel: '0–99 PTS',
		agtronNote: 'Agtron < 40',
		imagePath: '/art/zone-1-bunker.png',
	},
	{
		floor: 2,
		name: 'Sample Roasting Lab',
		shortName: 'F2 // SAMPLE LAB',
		pillLabel: 'F2 · Sample Lab',
		rangeLabel: '100–249 PTS',
		agtronNote: 'Agtron 45–65',
		imagePath: '/art/zone-2-roastlab.png',
	},
	{
		floor: 3,
		name: 'Espresso & Cupping Bar',
		shortName: 'F3 // ESPRESSO BAR',
		pillLabel: 'F3 · Espresso Bar',
		rangeLabel: '250–374 PTS',
		agtronNote: 'Agtron 65–76',
		imagePath: '/art/zone-3-cafebar.png',
	},
	{
		floor: 4,
		name: 'Nordic Skylight Brew Loft',
		shortName: 'F4 // NORDIC LOFT',
		pillLabel: 'F4 · Nordic Loft',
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

export interface MilestoneWhisper {
	threshold: number;
	text: string;
}

export const ROASTERY_MILESTONES: MilestoneWhisper[] = [
	{ threshold: 425, text: '425 pts · 2,200 MASL, floral clarity' },
	{ threshold: 350, text: '350 pts · Water chemistry matters now' },
	{ threshold: 225, text: '225 pts · Extraction dialed' },
	{ threshold: 100, text: '100 pts · First crack audible' },
];

export function getMilestoneWhisper(score: number): MilestoneWhisper | null {
	for (const m of ROASTERY_MILESTONES) {
		if (score >= m.threshold) return m;
	}
	return null;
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

export interface ZoneImageAsset {
	src: string;
	width?: number;
	height?: number;
}

interface Props {
	score: number;
	whisper?: string | null;
	zoneImages?: Partial<Record<1 | 2 | 3 | 4, ZoneImageAsset>>;
}

/**
 * Full-bleed pixel-art roastery stage with 0.8s zone crossfades, 14s subtle drift,
 * edge vignetting, lightweight ambient pixel particles, and milestone whispers.
 */
export function RoasteryBackdrop({ score, whisper, zoneImages }: Props) {
	const activeZone = getRoasteryZone(score);
	const showDustMotes = activeZone.floor >= 3;
	const showEmberGlow = activeZone.floor <= 2;

	return (
		<div
			className="roastery-viewport"
			aria-hidden="true"
			data-zone={activeZone.floor}
			data-zone-name={activeZone.name}
		>
			<div className="roastery-drift-layer">
				{ROASTERY_ZONES.map((zone) => {
					const isActive = zone.floor === activeZone.floor;
					const asset = zoneImages?.[zone.floor];
					const src = asset?.src || withBase(zone.imagePath);
					return (
						<img
							key={zone.floor}
							src={src}
							width={asset?.width}
							height={asset?.height}
							alt=""
							draggable={false}
							data-zone-plate={zone.floor}
							data-active={isActive ? 'true' : 'false'}
							className={`roastery-bg-plate ${isActive ? 'roastery-bg-plate--active' : ''}`}
							style={{ imageRendering: 'pixelated' }}
							loading="eager"
							decoding="async"
						/>
					);
				})}
			</div>

			{/* Subtle edge vignetting letting center artwork shine cleanly */}
			<div className="roastery-vignette" />

			{/* Lightweight transparent pixel-particle overlay */}
			<div className="roastery-particles">
				<div
					className={`roastery-glow ${
						showEmberGlow ? 'roastery-glow--ember' : 'roastery-glow--lamp'
					}`}
				/>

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

				{whisper && (
					<div key={whisper} className="roastery-whisper" data-testid="roastery-whisper">
						{whisper}
					</div>
				)}
			</div>
		</div>
	);
}
