import type { RoastTier } from '../../lib/coffeeMeta';

export type MascotMood = 'idle' | 'typing' | 'wrong' | 'leap';

interface Props {
	mood: MascotMood;
	tier?: RoastTier;
	size?: number;
}

const MASCOT_TIER_COLORS: Record<RoastTier, { body: string; hi: string; sh: string; aura: string }> = {
	'Green Bean': { body: '#99ae7e', hi: '#c7d6b1', sh: '#687d52', aura: '#c7d6b1' },
	Coal: { body: '#2a211d', hi: '#4a3d37', sh: '#17110e', aura: '#7d736d' },
	French: { body: '#63301c', hi: '#fff3e0', sh: '#3d1b0d', aura: '#d96b27' },
	'Medium-Dark': { body: '#8f4b20', hi: '#e6985e', sh: '#5c2c0e', aura: '#d96b27' },
	City: { body: '#bd752c', hi: '#f7c177', sh: '#854c16', aura: '#e6a82e' },
	Nordic: { body: '#cfa15e', hi: '#f7e5bc', sh: '#996f33', aura: '#2a9d8f' },
	Ultralight: { body: '#e8bc74', hi: '#fff7de', sh: '#bd8539', aura: '#ffd166' },
};

/**
 * Expressive transparent pixel-art Cremalion Mascot (espresso-bean / crema spirit)
 * rendered directly inside the roastery scene with reactive states.
 */
export function CremalionMascot({ mood, tier = 'Medium-Dark', size = 112 }: Props) {
	const pal = MASCOT_TIER_COLORS[tier] || MASCOT_TIER_COLORS['Medium-Dark'];

	return (
		<div
			className={`cremalion-mascot cremalion-mascot--${mood}`}
			aria-hidden="true"
			data-mood={mood}
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 24 26"
				width={size}
				height={Math.round((size * 26) / 24)}
				shapeRendering="crispEdges"
				className="pixel-svg cremalion-mascot__svg"
			>
				{/* Soft floating ground shadow */}
				<rect x="7" y="24" width="10" height="1" fill="#000000" opacity="0.35" />

				{/* Steam / Crema wisps above head */}
				{mood !== 'wrong' && (
					<g className="mascot-steam">
						<rect x="9" y="1" width="2" height="2" fill="#f7efe5" opacity="0.65" />
						<rect x="13" y="2" width="2" height="2" fill={pal.aura} opacity="0.8" />
						{mood === 'leap' && (
							<>
								<rect x="4" y="4" width="2" height="2" fill="#ffd166" />
								<rect x="18" y="3" width="2" height="2" fill="#2a9d8f" />
								<rect x="2" y="12" width="2" height="2" fill="#ffd166" />
								<rect x="20" y="11" width="2" height="2" fill="#f7efe5" />
								<rect x="6" y="21" width="2" height="2" fill="#ffd166" />
								<rect x="16" y="21" width="2" height="2" fill="#2a9d8f" />
							</>
						)}
					</g>
				)}

				{/* Wrong guess dark smoke puff */}
				{mood === 'wrong' && (
					<g className="mascot-smoke-puff">
						<rect x="3" y="5" width="4" height="3" fill="#594f4a" opacity="0.85" />
						<rect x="17" y="4" width="4" height="3" fill="#473e39" opacity="0.85" />
						<rect x="6" y="1" width="5" height="3" fill="#6b6059" opacity="0.75" />
						<rect x="13" y="1" width="4" height="3" fill="#594f4a" opacity="0.75" />
					</g>
				)}

				{/* Crema Tuft Crown */}
				<rect x="9" y="5" width="6" height="2" fill="#f7efe5" />
				<rect x="11" y="4" width="3" height="1" fill="#fffaf0" />
				<rect x="8" y="6" width="1" height="1" fill="#e6cfa8" />
				<rect x="15" y="6" width="1" height="1" fill="#e6cfa8" />

				{/* Bean Body Outline */}
				<rect x="7" y="7" width="10" height="1" fill="#170e09" />
				<rect x="5" y="8" width="2" height="1" fill="#170e09" />
				<rect x="17" y="8" width="2" height="1" fill="#170e09" />
				<rect x="4" y="9" width="1" height="10" fill="#170e09" />
				<rect x="19" y="9" width="1" height="10" fill="#170e09" />
				<rect x="5" y="19" width="2" height="1" fill="#170e09" />
				<rect x="17" y="19" width="2" height="1" fill="#170e09" />
				<rect x="7" y="20" width="10" height="1" fill="#170e09" />

				{/* Bean Body Fill */}
				<rect x="7" y="8" width="10" height="12" fill={pal.body} />
				<rect x="5" y="9" width="14" height="10" fill={pal.body} />

				{/* Specular Highlight & Shadow Shading */}
				<rect x="6" y="9" width="3" height="6" fill={pal.hi} opacity="0.65" />
				<rect x="7" y="8" width="4" height="2" fill={pal.hi} opacity="0.55" />
				<rect x="16" y="10" width="2" height="8" fill={pal.sh} />
				<rect x="8" y="18" width="9" height="2" fill={pal.sh} />

				{/* Subtle Top Bean Crease */}
				<rect x="11" y="8" width="2" height="2" fill="#170e09" opacity="0.45" />
				<rect x="12" y="10" width="1" height="1" fill="#170e09" opacity="0.45" />

				{/* Cute Little Stubby Arms */}
				{mood === 'leap' ? (
					<>
						<rect x="2" y="10" width="2" height="2" fill={pal.body} />
						<rect x="20" y="10" width="2" height="2" fill={pal.body} />
					</>
				) : (
					<>
						<rect x="3" y="14" width="1" height="3" fill={pal.sh} />
						<rect x="20" y="14" width="1" height="3" fill={pal.sh} />
					</>
				)}

				{/* Expressive Pixel Eyes & Mouth */}
				{mood === 'wrong' ? (
					<>
						{/* > < squint eyes */}
						<rect x="7" y="12" width="1" height="1" fill="#fffaf0" />
						<rect x="8" y="13" width="1" height="1" fill="#fffaf0" />
						<rect x="7" y="14" width="1" height="1" fill="#fffaf0" />
						<rect x="16" y="12" width="1" height="1" fill="#fffaf0" />
						<rect x="15" y="13" width="1" height="1" fill="#fffaf0" />
						<rect x="16" y="14" width="1" height="1" fill="#fffaf0" />
						{/* wavy frown */}
						<rect x="10" y="16" width="4" height="1" fill="#170e09" />
					</>
				) : mood === 'leap' ? (
					<>
						{/* ^ ^ happy arc eyes */}
						<rect x="7" y="13" width="1" height="1" fill="#fffaf0" />
						<rect x="8" y="12" width="1" height="1" fill="#fffaf0" />
						<rect x="9" y="13" width="1" height="1" fill="#fffaf0" />
						<rect x="14" y="13" width="1" height="1" fill="#fffaf0" />
						<rect x="15" y="12" width="1" height="1" fill="#fffaf0" />
						<rect x="16" y="13" width="1" height="1" fill="#fffaf0" />
						{/* rosy cheeks + big smile */}
						<rect x="6" y="15" width="2" height="1" fill="#f28482" />
						<rect x="16" y="15" width="2" height="1" fill="#f28482" />
						<rect x="10" y="15" width="4" height="2" fill="#fffaf0" />
					</>
				) : mood === 'typing' ? (
					<>
						{/* Curious wide eyes leaning forward */}
						<rect x="7" y="12" width="2" height="3" fill="#170e09" />
						<rect x="7" y="12" width="1" height="1" fill="#fffaf0" />
						<rect x="14" y="12" width="2" height="3" fill="#170e09" />
						<rect x="14" y="12" width="1" height="1" fill="#fffaf0" />
						<rect x="10" y="16" width="2" height="1" fill="#170e09" />
					</>
				) : (
					<>
						{/* Cozy calm idle eyes */}
						<rect x="8" y="12" width="2" height="2" fill="#170e09" />
						<rect x="8" y="12" width="1" height="1" fill="#fffaf0" />
						<rect x="14" y="12" width="2" height="2" fill="#170e09" />
						<rect x="14" y="12" width="1" height="1" fill="#fffaf0" />
						<rect x="6" y="15" width="2" height="1" fill="#f28482" opacity="0.7" />
						<rect x="16" y="15" width="2" height="1" fill="#f28482" opacity="0.7" />
						<rect x="11" y="15" width="2" height="1" fill="#170e09" />
					</>
				)}
			</svg>
		</div>
	);
}
