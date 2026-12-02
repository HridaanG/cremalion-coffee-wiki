import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

export const collections = {
	docs: defineCollection({
		loader: docsLoader(),
		schema: docsSchema({
			extend: z.object({
				category: z
					.enum(['varietals', 'processing', 'brewing', 'science', 'origins', 'roasters'])
					.optional(),
				aliases: z.array(z.string()).default([]),
				roast_tier: z
					.enum(['Coal', 'French / Vienna', 'Full City', 'City', 'Nordic', 'Ultralight'])
					.optional(),
				roast_points: z
					.union([
						z.literal(10),
						z.literal(15),
						z.literal(30),
						z.literal(60),
						z.literal(85),
						z.literal(100),
					])
					.optional(),
				prompts: z.array(z.string()).default([]),
				specs: z.record(z.string(), z.string()).optional(),
				sponsored: z.boolean().default(false),
				shop_url: z.string().optional(),
			}),
		}),
	}),
};
