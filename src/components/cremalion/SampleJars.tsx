import { ROAST_TIERS, type RoastTier } from '../../lib/coffeeMeta';
import type { PoolEntry } from '../../lib/cremalionMatcher';

export interface SampleJarEntry {
	round: number;
	entry: PoolEntry | null;
	points: number;
	skipped?: boolean;
}

const JAR_FILL_COLORS: Record<RoastTier, { main: string; light: string }> = {
	Coal: { main: '#1b120e', light: '#3d312b' },
	'French / Vienna': { main: '#592916', light: '#995334' },
	'Full City': { main: '#8f4b20', light: '#d96b27' },
	City: { main: '#b56e2b', light: '#f0b36a' },
	Nordic: { main: '#2a9d8f', light: '#7be0d3' },
	Ultralight: { main: '#e3ad62', light: '#fff3d1' },
};

interface Props {
	items: SampleJarEntry[];
	currentRound: number;
	totalRounds?: number;
}

export function SampleJars({ items, currentRound, totalRounds = 5 }: Props) {
	return (
		<div className="sample-jars" aria-label="Sample Jars Progress">
			{Array.from({ length: totalRounds }, (_, idx) => {
				const item = items[idx];
				const isCurrent = !item && idx === currentRound;
				const tier = item?.entry?.roast_tier;
				const colors = tier ? JAR_FILL_COLORS[tier] : undefined;

				return (
					<div
						key={idx}
						className={`sample-jar ${isCurrent ? 'sample-jar--active' : ''} ${
							item ? 'sample-jar--filled' : ''
						}`}
						title={
							item?.entry
								? `Round ${idx + 1}: ${item.entry.title} (${item.entry.roast_tier}, +${item.points} pts)`
								: item?.skipped
								? `Round ${idx + 1}: Skipped (0 pts)`
								: `Sample Jar ${idx + 1}`
						}
					>
						<svg
							viewBox="0 0 20 26"
							width="38"
							height="49"
							shapeRendering="crispEdges"
							className="pixel-svg"
							aria-hidden="true"
						>
							{/* Cork stopper */}
							<rect x="6" y="1" width="8" height="3" fill="#b87c4b" />
							<rect x="5" y="4" width="10" height="2" fill="#2c1a12" />
							{/* Glass jar outline */}
							<rect x="4" y="6" width="12" height="1" fill="#2c1a12" />
							<rect x="3" y="7" width="1" height="16" fill="#2c1a12" />
							<rect x="16" y="7" width="1" height="16" fill="#2c1a12" />
							<rect x="4" y="23" width="12" height="1" fill="#2c1a12" />
							<rect x="4" y="7" width="12" height="16" fill="#fffaf0" opacity="0.88" />

							{/* Roasted bean fill when completed */}
							{colors && (
								<>
									<rect x="4" y="12" width="12" height="11" fill={colors.main} />
									<rect x="5" y="11" width="4" height="3" fill={colors.light} />
									<rect x="11" y="12" width="3" height="2" fill={colors.light} />
									<rect x="7" y="16" width="4" height="2" fill={colors.light} />
									<rect x="10" y="19" width="4" height="2" fill={colors.light} />
								</>
							)}

							{/* Glass shine highlight */}
							<rect x="5" y="8" width="1" height="13" fill="#ffffff" opacity="0.65" />
						</svg>

						<div className="sample-jar__label">
							{item ? (
								item.entry ? (
									<span>
										{ROAST_TIERS[item.entry.roast_tier].emoji} +{item.points}
									</span>
								) : (
									<span>— 0</span>
								)
							) : (
								<span>JAR {idx + 1}</span>
							)}
						</div>
					</div>
				);
			})}
		</div>
	);
}
