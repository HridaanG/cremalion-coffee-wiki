import type { RoastTier } from '../../lib/coffeeMeta';
import { PixelBean } from '../PixelBean';

const LIQUOR_COLORS: Record<RoastTier, string> = {
	'Green Bean': '#72875b',
	Coal: '#2b201b',
	French: '#5e2e19',
	'Medium-Dark': '#9c4b1e',
	City: '#c98824',
	Nordic: '#d9ad4e',
	Ultralight: '#ead08b',
};

interface Props {
	roundNumber: number;
	isCurrent: boolean;
	tier: RoastTier | null;
	missed: boolean;
	tooltip: string;
}

/**
 * Physical 16-bit ceramic cupping-bowl round indicator seated along the console ledge.
 * Renders the earned rarity PixelBean sprite once a round completes (including Green Bean on miss/timeout).
 */
export function CuppingBowlPip({ roundNumber, isCurrent, tier, missed, tooltip }: Props) {
	const earnedTier: RoastTier | null = tier || (missed ? 'Green Bean' : null);
	const liquorColor = earnedTier ? LIQUOR_COLORS[earnedTier] : null;

	return (
		<div
			className={`rc-bowl-pip ${isCurrent ? 'rc-bowl-pip--current' : ''} ${earnedTier ? 'rc-bowl-pip--filled' : ''}`}
			title={tooltip}
			aria-label={tooltip}
		>
			{earnedTier ? (
				<div className="rc-bowl-earned">
					<PixelBean tier={earnedTier} size={20} animate={false} className="rc-bowl-bean" />
					<span
						className="rc-bowl-base-bar"
						style={{ backgroundColor: liquorColor || '#54463e' }}
						aria-hidden="true"
					/>
				</div>
			) : (
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 22 18"
					width="26"
					height="21"
					shapeRendering="crispEdges"
					className="pixel-svg"
					aria-hidden="true"
				>
					{/* Subtle steam pixel on current active bowl */}
					{isCurrent && (
						<>
							<rect x="8" y="1" width="1" height="2" fill="#f6efe2" opacity="0.7" />
							<rect x="13" y="0" width="1" height="2" fill="#e2be76" opacity="0.85" />
						</>
					)}

					{/* Ceramic rim */}
					<rect x="3" y="4" width="16" height="1" fill="#e5dac2" />
					<rect x="2" y="5" width="1" height="4" fill="#d3c5ab" />
					<rect x="19" y="5" width="1" height="4" fill="#d3c5ab" />

					{/* Empty interior basin */}
					<rect x="3" y="5" width="16" height="4" fill="#33241c" />

					{/* Ceramic exterior bowl body & foot ring */}
					<rect x="3" y="9" width="16" height="3" fill="#efe6d3" />
					<rect x="4" y="12" width="14" height="2" fill="#d3c5ab" />
					<rect x="6" y="14" width="10" height="2" fill="#b8a88d" />

					{/* Active brass pip number mark */}
					{isCurrent && <rect x="10" y="16" width="2" height="1" fill="#b88628" />}
				</svg>
			)}
			<span className="rc-bowl-tooltip" role="tooltip">
				Bowl {roundNumber}: {tooltip}
			</span>
		</div>
	);
}
