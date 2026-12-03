import type { RoastTier } from '../../lib/coffeeMeta';

export const TIER_AGTRON_MIDPOINT: Record<RoastTier, number> = {
	Coal: 26,
	'French / Vienna': 36,
	'Full City': 50,
	City: 63,
	Nordic: 77,
	Ultralight: 90,
};

const PRESETS: { tier: RoastTier; code: string; agtron: number }[] = [
	{ tier: 'Coal', code: 'COAL', agtron: 26 },
	{ tier: 'French / Vienna', code: 'FR/V', agtron: 36 },
	{ tier: 'Full City', code: 'FULL', agtron: 50 },
	{ tier: 'City', code: 'CITY', agtron: 63 },
	{ tier: 'Nordic', code: 'NRDC', agtron: 77 },
	{ tier: 'Ultralight', code: 'ULT', agtron: 90 },
];

interface Props {
	activeTier: RoastTier | null;
	previewTier: RoastTier | null;
	onPreviewTier: (tier: RoastTier | null) => void;
}

function agtronToAngle(agtron: number): number {
	const clamped = Math.max(20, Math.min(95, agtron));
	const pct = (clamped - 20) / (95 - 20);
	return -74 + pct * 148;
}

/**
 * Interactive analog Agtron Gourmet NIR Spectrometer Dial mounted on the
 * Roaster's Cupping Console. Sweeps across 20–95 Agtron on each shot reveal.
 */
export function AgtronDial({ activeTier, previewTier, onPreviewTier }: Props) {
	const displayTier = activeTier || previewTier;
	const reading = displayTier ? TIER_AGTRON_MIDPOINT[displayTier] : null;
	const needleAngle = reading !== null ? agtronToAngle(reading) : -74;

	return (
		<div className="rc-agtron-panel" aria-label="Agtron Spectrometer Dial">
			<div className="rc-agtron-header">
				<span>AGTRON NIR</span>
				<span className="rc-agtron-readout" data-testid="agtron-dial-readout">
					{reading !== null ? `${reading} GOURMET` : '-- STANDING BY'}
				</span>
			</div>

			<svg
				viewBox="0 0 180 96"
				width="176"
				height="92"
				role="img"
				aria-label={
					reading !== null
						? `Agtron spectrometer reading ${reading} Gourmet (${displayTier})`
						: 'Agtron spectrometer standing by'
				}
			>
				{/* Meter Faceplate */}
				<rect x="4" y="4" width="172" height="88" rx="2" fill="#18100c" stroke="#6f511c" strokeWidth="1" />

				{/* Subtle Calibrated Roast Arc Bands */}
				<path d="M 24 82 A 66 66 0 0 1 42 36" fill="none" stroke="#4f433d" strokeWidth="6" />
				<path d="M 43 35 A 66 66 0 0 1 68 20" fill="none" stroke="#7a3e22" strokeWidth="6" />
				<path d="M 70 20 A 66 66 0 0 1 95 16" fill="none" stroke="#c2551a" strokeWidth="6" />
				<path d="M 97 16 A 66 66 0 0 1 122 23" fill="none" stroke="#d19926" strokeWidth="6" />
				<path d="M 124 24 A 66 66 0 0 1 143 41" fill="none" stroke="#1f7a6e" strokeWidth="6" />
				<path d="M 144 43 A 66 66 0 0 1 156 82" fill="none" stroke="#e5dac2" strokeWidth="6" />

				{/* Scale Ticks */}
				<text x="16" y="88" fill="#8f7d69" fontSize="8" fontFamily="JetBrains Mono, monospace">20</text>
				<text x="84" y="34" fill="#8f7d69" fontSize="8" fontFamily="JetBrains Mono, monospace">58</text>
				<text x="155" y="88" fill="#8f7d69" fontSize="8" fontFamily="JetBrains Mono, monospace">95</text>

				{/* Sweeping Mechanical Needle */}
				<g
					className="rc-agtron-needle"
					style={{ transform: `rotate(${needleAngle}deg)` }}
				>
					<line
						x1="90"
						y1="84"
						x2="90"
						y2="24"
						stroke={reading !== null ? '#e2be76' : '#7b6855'}
						strokeWidth="2.5"
						strokeLinecap="square"
					/>
					<polygon points="87,28 90,18 93,28" fill={reading !== null ? '#c2551a' : '#7b6855'} />
				</g>

				{/* Brass Pivot Hub */}
				<circle cx="90" cy="84" r="6" fill="#b88628" stroke="#18100c" strokeWidth="1.5" />
				<circle cx="90" cy="84" r="2" fill="#f6efe2" />
			</svg>

			<div className="rc-agtron-presets" role="group" aria-label="Calibrate Agtron scale zones">
				{PRESETS.map((preset) => {
					const isActive = displayTier === preset.tier;
					return (
						<button
							key={preset.tier}
							type="button"
							className={`rc-agtron-tick-btn ${isActive ? 'rc-agtron-tick-btn--active' : ''}`}
							onClick={() => onPreviewTier(previewTier === preset.tier ? null : preset.tier)}
							title={`${preset.tier}: ~${preset.agtron} Agtron`}
						>
							{preset.code}
						</button>
					);
				})}
			</div>
		</div>
	);
}
