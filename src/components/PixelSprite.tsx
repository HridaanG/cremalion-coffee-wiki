import type { WikiCategory } from '../lib/coffeeMeta';
import { CATEGORY_SPRITES, gridToRects } from '../data/pixelSprites';

interface Props {
	category: WikiCategory;
	size?: number;
	className?: string;
	label?: string;
}

export function PixelSprite({ category, size = 32, className = '', label }: Props) {
	const sprite = CATEGORY_SPRITES[category] || CATEGORY_SPRITES.varietals;
	const rects = gridToRects(sprite.grid, sprite.palette);

	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 16 16"
			width={size}
			height={size}
			shapeRendering="crispEdges"
			className={`pixel-svg ${className}`.trim()}
			role={label ? 'img' : undefined}
			aria-label={label}
			aria-hidden={label ? undefined : true}
		>
			{rects.map((r, i) => (
				<rect key={i} x={r.x} y={r.y} width={1} height={1} fill={r.fill} />
			))}
		</svg>
	);
}
