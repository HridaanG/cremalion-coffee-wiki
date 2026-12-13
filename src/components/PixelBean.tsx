import { ROAST_TIERS, type RoastTier, type RoastTierSlug } from '../lib/coffeeMeta';
import { getBeanSprite } from '../data/pixelSprites';

interface Props {
	tier?: RoastTier | RoastTierSlug | string;
	size?: number;
	className?: string;
	animate?: boolean;
}

export function PixelBean({
	tier = 'Medium-Dark',
	size = 48,
	className = '',
	animate = true,
}: Props) {
	const sprite = getBeanSprite(tier);
	const tierMeta = ROAST_TIERS[sprite.tier];
	const tierSlug = tierMeta.slug;

	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 16 16"
			width={size}
			height={size}
			shapeRendering="crispEdges"
			className={`pixel-svg pixel-bean pixel-bean--${tierSlug} ${animate ? 'pixel-bean--animated' : ''} ${className}`.trim()}
			aria-label={`${sprite.tier} coffee bean pixel sprite`}
			role="img"
		>
			<g className="pixel-bean__body">
				{sprite.rects.map((r, i) => (
					<rect key={`b-${i}`} x={r.x} y={r.y} width={1} height={1} fill={r.fill} />
				))}
			</g>
			<g className="pixel-bean__particles">
				{sprite.particles.map((p, i) => (
					<rect key={`p-${i}`} x={p.x} y={p.y} width={1} height={1} fill={p.fill} />
				))}
			</g>
		</svg>
	);
}
