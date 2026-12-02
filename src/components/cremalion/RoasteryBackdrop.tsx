export interface RoasteryZoneInfo {
	floor: 1 | 2 | 3 | 4;
	name: string;
	shortName: string;
	rangeLabel: string;
	agtronNote: string;
}

export const ROASTERY_ZONES: RoasteryZoneInfo[] = [
	{
		floor: 1,
		name: 'Coal Bunker Basement',
		shortName: 'F1 // COAL BUNKER',
		rangeLabel: '0–99 PTS',
		agtronNote: 'Agtron < 40',
	},
	{
		floor: 2,
		name: 'Sample Roasting Lab',
		shortName: 'F2 // SAMPLE LAB',
		rangeLabel: '100–249 PTS',
		agtronNote: 'Agtron 45–65',
	},
	{
		floor: 3,
		name: 'Espresso & Cupping Bar',
		shortName: 'F3 // ESPRESSO BAR',
		rangeLabel: '250–374 PTS',
		agtronNote: 'Agtron 65–76',
	},
	{
		floor: 4,
		name: 'Nordic Skylight Brew Loft',
		shortName: 'F4 // NORDIC LOFT',
		rangeLabel: '375–500 PTS',
		agtronNote: 'Agtron 78–92',
	},
];

export function getRoasteryZone(score: number): RoasteryZoneInfo {
	if (score >= 375) return ROASTERY_ZONES[3];
	if (score >= 250) return ROASTERY_ZONES[2];
	if (score >= 100) return ROASTERY_ZONES[1];
	return ROASTERY_ZONES[0];
}

interface Props {
	score: number;
}

/**
 * Full-viewport 4-story pixel-art specialty coffee roastery cross-section.
 * Smoothly pans vertically upward from Floor 1 (bottom) to Floor 4 (top)
 * as the player's cumulative score climbs. Zero external image files.
 */
export function RoasteryBackdrop({ score }: Props) {
	const activeZone = getRoasteryZone(score);
	// Stack order top->bottom: Floor 4 (0%), Floor 3 (-25%), Floor 2 (-50%), Floor 1 (-75%)
	const translatePercent = (4 - activeZone.floor) * -25;

	return (
		<>
			<div
				className="roastery-viewport"
				aria-hidden="true"
				data-zone={activeZone.floor}
				data-zone-name={activeZone.name}
			>
				<div
					className="roastery-tower"
					style={{ transform: `translateY(${translatePercent}%)` }}
				>
					{/* ================= ZONE 4: NORDIC SKYLIGHT BREW LOFT ================= */}
					<section className="roastery-floor roastery-floor--4">
						<svg
							viewBox="0 0 320 180"
							preserveAspectRatio="xMidYMid slice"
							shapeRendering="crispEdges"
							className="roastery-svg"
						>
							{/* Sunlit sky & distant misty coffee mountains visible through tall arched windows */}
							<rect width="320" height="180" fill="#e9f4ee" />
							<rect x="0" y="0" width="320" height="18" fill="#d9c6a5" />
							<rect x="0" y="18" width="320" height="4" fill="#2c1a12" />

							{/* Tall arched pixel windows */}
							{[24, 118, 212].map((wx, idx) => (
								<g key={`win-${idx}`}>
									<rect x={wx} y="26" width="84" height="106" fill="#bde4dc" />
									<rect x={wx + 8} y="20" width="68" height="8" fill="#bde4dc" />
									{/* Distant misty green mountains */}
									<polygon
										points={`${wx},112 ${wx + 24},74 ${wx + 48},96 ${wx + 68},68 ${wx + 84},104 ${wx + 84},132 ${wx},132`}
										fill="#2a9d8f"
									/>
									<polygon
										points={`${wx},120 ${wx + 32},90 ${wx + 56},108 ${wx + 84},88 ${wx + 84},132 ${wx},132`}
										fill="#1f6e64"
									/>
									{/* Sunbeam stripes */}
									<polygon
										points={`${wx + 10},26 ${wx + 26},26 ${wx + 54},132 ${wx + 34},132`}
										fill="#fffaf0"
										opacity="0.35"
									/>
									{/* Window mullions */}
									<rect x={wx} y="26" width="3" height="106" fill="#2c1a12" />
									<rect x={wx + 81} y="26" width="3" height="106" fill="#2c1a12" />
									<rect x={wx + 40} y="20" width="3" height="112" fill="#2c1a12" />
									<rect x={wx} y="78" width="84" height="3" fill="#2c1a12" />
									<rect x={wx} y="130" width="84" height="4" fill="#2c1a12" />
								</g>
							))}

							{/* Warm Scandinavian oak floor & tasting counter */}
							<rect x="0" y="140" width="320" height="40" fill="#dfc296" />
							<rect x="0" y="140" width="320" height="3" fill="#2c1a12" />

							{/* Hanging pixel coffee plants */}
							{[14, 108, 202, 298].map((px, i) => (
								<g key={`plant-${i}`}>
									<rect x={px + 4} y="22" width="1" height="18" fill="#2c1a12" />
									<rect x={px} y="40" width="9" height="7" fill="#d96b27" />
									<rect x={px - 3} y="44" width="4" height="6" fill="#2a9d8f" />
									<rect x={px + 8} y="45" width="4" height="7" fill="#2a9d8f" />
									<rect x={px + 2} y="37" width="5" height="3" fill="#2a9d8f" />
								</g>
							))}

							{/* Pour-over bar with glowing glass carafes */}
							<rect x="36" y="128" width="88" height="24" fill="#b87c4b" />
							<rect x="36" y="128" width="88" height="3" fill="#2c1a12" />
							{[48, 76, 102].map((cx, i) => (
								<g key={`carafe-${i}`}>
									<rect x={cx} y="114" width="12" height="14" fill="#fffaf0" />
									<rect x={cx + 2} y="120" width="8" height="6" fill="#d96b27" />
									<rect x={cx + 1} y="106" width="10" height="8" fill="#2a9d8f" />
									<rect x={cx - 1} y="106" width="14" height="2" fill="#2c1a12" />
								</g>
							))}

							{/* Floor slab divider */}
							<rect x="0" y="174" width="320" height="6" fill="#2c1a12" />
						</svg>
					</section>

					{/* ================= ZONE 3: ESPRESSO & CUPPING BAR ================= */}
					<section className="roastery-floor roastery-floor--3">
						<svg
							viewBox="0 0 320 180"
							preserveAspectRatio="xMidYMid slice"
							shapeRendering="crispEdges"
							className="roastery-svg"
						>
							{/* Warm timber cafe walls */}
							<rect width="320" height="180" fill="#ead4b4" />
							{[0, 40, 80, 120, 160, 200, 240, 280].map((x) => (
								<rect key={`pan-${x}`} x={x} y="0" width="2" height="132" fill="#d4b48a" />
							))}

							{/* Menu chalkboard */}
							<rect x="198" y="20" width="96" height="58" fill="#2c1a12" />
							<rect x="202" y="24" width="88" height="50" fill="#243530" />
							<rect x="210" y="32" width="44" height="3" fill="#f4ebd9" />
							<rect x="210" y="42" width="66" height="2" fill="#96ece2" />
							<rect x="210" y="50" width="52" height="2" fill="#f4ebd9" />
							<rect x="210" y="58" width="60" height="2" fill="#d96b27" />

							{/* Warm timber cafe counter */}
							<rect x="18" y="108" width="284" height="46" fill="#8f542e" />
							<rect x="14" y="104" width="292" height="6" fill="#2c1a12" />
							<rect x="18" y="154" width="284" height="20" fill="#5e3419" />

							{/* Chrome 2-group Espresso Machine pulling golden crema shots */}
							<rect x="34" y="64" width="76" height="40" fill="#e6dfd3" />
							<rect x="34" y="64" width="76" height="5" fill="#2c1a12" />
							<rect x="38" y="69" width="68" height="8" fill="#2a9d8f" />
							{/* Groupheads & golden espresso streams */}
							<rect x="46" y="79" width="12" height="7" fill="#2c1a12" />
							<rect x="82" y="79" width="12" height="7" fill="#2c1a12" />
							<rect x="51" y="86" width="2" height="10" fill="#d96b27" className="roastery-pulse" />
							<rect x="87" y="86" width="2" height="10" fill="#d96b27" className="roastery-pulse" />
							{/* Espresso cups */}
							<rect x="47" y="95" width="10" height="9" fill="#fffaf0" />
							<rect x="83" y="95" width="10" height="9" fill="#fffaf0" />
							{/* Steam wisps */}
							<rect x="44" y="52" width="3" height="6" fill="#fffaf0" className="roastery-steam" />
							<rect x="94" y="48" width="3" height="8" fill="#fffaf0" className="roastery-steam" />

							{/* Cupping table bowls & silver spoons */}
							{[154, 178, 202, 226, 250].map((bx, i) => (
								<g key={`bowl-${i}`}>
									<rect x={bx} y="96" width="16" height="8" fill="#fffaf0" />
									<rect x={bx + 2} y="96" width="12" height="3" fill="#6b3e26" />
									<rect x={bx + 14} y="90" width="2" height="10" fill="#c9bba3" />
								</g>
							))}

							{/* Floor slab divider */}
							<rect x="0" y="174" width="320" height="6" fill="#2c1a12" />
						</svg>
					</section>

					{/* ================= ZONE 2: SAMPLE ROASTING LAB ================= */}
					<section className="roastery-floor roastery-floor--2">
						<svg
							viewBox="0 0 320 180"
							preserveAspectRatio="xMidYMid slice"
							shapeRendering="crispEdges"
							className="roastery-svg"
						>
							{/* Warm amber tungsten studio wall */}
							<rect width="320" height="180" fill="#5e3b28" />
							<rect x="0" y="138" width="320" height="36" fill="#3e2518" />

							{/* Hanging amber tungsten pendant lights + warm light cones */}
							{[74, 246].map((lx, i) => (
								<g key={`bulb-${i}`}>
									<polygon
										points={`${lx},22 ${lx - 52},140 ${lx + 52},140`}
										fill="#f7c873"
										opacity="0.16"
									/>
									<rect x={lx - 1} y="0" width="2" height="16" fill="#2c1a12" />
									<rect x={lx - 8} y="16" width="16" height="5" fill="#d96b27" />
									<rect x={lx - 4} y="21" width="8" height="6" fill="#fff3b0" />
								</g>
							))}

							{/* Shelving with numbered sample tins */}
							<rect x="196" y="40" width="104" height="5" fill="#2c1a12" />
							<rect x="196" y="76" width="104" height="5" fill="#2c1a12" />
							{[204, 224, 244, 264, 282].map((tx, i) => (
								<g key={`tin-${i}`}>
									<rect x={tx} y="26" width="14" height="14" fill="#c9bba3" />
									<rect x={tx + 2} y="30" width="10" height="4" fill="#d96b27" />
									<rect x={tx} y="62" width="14" height="14" fill="#eae0cc" />
									<rect x={tx + 2} y="66" width="10" height="4" fill="#2a9d8f" />
								</g>
							))}

							{/* Dual Sample Drum Roasters + Copper Cooling Trays */}
							<rect x="26" y="76" width="124" height="62" fill="#2c1a12" />
							<rect x="34" y="84" width="44" height="32" fill="#d96b27" />
							<rect x="86" y="84" width="54" height="32" fill="#b86b35" />
							{/* Cooling tray & stirrer */}
							<rect x="42" y="122" width="96" height="12" fill="#e6985e" />
							<rect x="64" y="114" width="4" height="14" fill="#2c1a12" />
							{/* Flickering blue-orange gas jets */}
							{[40, 52, 64, 96, 108, 120].map((fx, i) => (
								<g key={`jet-${i}`} className="roastery-flame">
									<rect x={fx} y="116" width="6" height="5" fill="#2a9d8f" />
									<rect x={fx + 1} y="113" width="4" height="4" fill="#ffd166" />
								</g>
							))}

							<rect x="0" y="174" width="320" height="6" fill="#2c1a12" />
						</svg>
					</section>

					{/* ================= ZONE 1: COAL BUNKER BASEMENT ================= */}
					<section className="roastery-floor roastery-floor--1">
						<svg
							viewBox="0 0 320 180"
							preserveAspectRatio="xMidYMid slice"
							shapeRendering="crispEdges"
							className="roastery-svg"
						>
							{/* Dark basement brick masonry */}
							<rect width="320" height="180" fill="#231510" />
							{[16, 40, 64, 88, 112].map((by, row) =>
								[10, 54, 98, 142, 186, 230, 274].map((bx, col) => (
									<rect
										key={`bk-${row}-${col}`}
										x={bx + (row % 2 ? 16 : 0)}
										y={by}
										width="34"
										height="14"
										fill="#342018"
									/>
								))
							)}

							{/* Rising gray smoke pixels */}
							<g className="roastery-smoke">
								<rect x="82" y="18" width="12" height="10" fill="#594d47" opacity="0.6" />
								<rect x="92" y="34" width="10" height="8" fill="#6b5e57" opacity="0.55" />
								<rect x="78" y="48" width="14" height="10" fill="#4f433d" opacity="0.7" />
							</g>

							{/* Cast-iron drum roaster glowing dimly with embers */}
							<rect x="44" y="72" width="96" height="72" fill="#170d09" />
							<rect x="52" y="80" width="80" height="42" fill="#3a251c" />
							<rect x="64" y="92" width="56" height="18" fill="#2c1a12" />
							<rect x="70" y="126" width="44" height="10" fill="#d96b27" className="roastery-pulse" />
							<rect x="78" y="128" width="28" height="6" fill="#ffd166" className="roastery-pulse" />

							{/* Burlap green-coffee sacks stacked in corner */}
							{[
								{ x: 206, y: 112, w: 46, h: 36 },
								{ x: 254, y: 112, w: 46, h: 36 },
								{ x: 228, y: 80, w: 46, h: 34 },
							].map((sack, i) => (
								<g key={`sack-${i}`}>
									<rect x={sack.x} y={sack.y} width={sack.w} height={sack.h} fill="#9c7e54" />
									<rect x={sack.x} y={sack.y} width={sack.w} height="3" fill="#2c1a12" />
									<rect x={sack.x + 8} y={sack.y + 12} width="28" height="8" fill="#705736" />
								</g>
							))}

							{/* Concrete basement floor */}
							<rect x="0" y="144" width="320" height="36" fill="#170e0b" />
							<rect x="0" y="144" width="320" height="4" fill="#2c1a12" />
						</svg>
					</section>
				</div>
			</div>

			{/* Subtle Vertical Roastery Floor / Agtron Gauge pinned on edge */}
			<aside
				className="roastery-gauge"
				aria-label="Roastery Floor and Agtron Zone Gauge"
			>
				<div className="roastery-gauge__title">FLOOR</div>
				{[...ROASTERY_ZONES].reverse().map((zone) => {
					const active = zone.floor === activeZone.floor;
					const unlocked = score >= (zone.floor === 1 ? 0 : zone.floor === 2 ? 100 : zone.floor === 3 ? 250 : 375);
					return (
						<div
							key={zone.floor}
							className={`roastery-gauge__step ${active ? 'roastery-gauge__step--active' : ''} ${
								unlocked ? 'roastery-gauge__step--unlocked' : ''
							}`}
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
