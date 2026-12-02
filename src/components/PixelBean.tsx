import type { RoastTier } from '../lib/coffeeMeta';
import { BEAN_GRID, BEAN_PALETTES, BEAN_PARTICLES, gridToRects } from '../data/pixelSprites';

interface Props {
	tier?: RoastTier;
	size?: number;
	className?: string;
	animate?: boolean;
}

export function PixelBean({
	tier = 'Full City',
	size = 48,
	className = '',
	animate = true,
}: Props) {
	const rects = gridToRects(BEAN_GRID, BEAN_PALETTES[tier] || BEAN_PALETTES['Full City']);
	const particles = BEAN_PARTICLES[tier] || [];
	const tierSlug = tier.toLowerCase().replace(/[^a-z0-9]+/g, '-');

	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 16 16"
			width={size}
			height={size}
			shapeRendering="crispEdges"
			className={`pixel-svg pixel-bean pixel-bean--${tierSlug} ${animate ? 'pixel-bean--animated' : ''} ${className}`.trim()}
			aria-label={`${tier} roast coffee bean pixel sprite`}
			role="img"
		>
			<g className="pixel-bean__body">
				{rects.map((r, i) => (
					<rect key={`b-${i}`} x={r.x} y={r.y} width={1} height={1} fill={r.fill} />
				))}
			</g>
			<g className="pixel-bean__particles">
				{particles.map((p, i) => (
					<rect key={`p-${i}`} x={p.x} y={p.y} width={1} height={1} fill={p.fill} />
				))}
			</g>
		</svg>
	);
}
