import type { RoastPoints, RoastTier, WikiCategory } from './coffeeMeta';

export interface PoolEntry {
	slug: string;
	url: string;
	wikiUrl?: string;
	hasWikiPage?: boolean;
	title: string;
	category: WikiCategory;
	aliases: string[];
	roast_tier: RoastTier;
	roast_points: RoastPoints;
	prompts: string[];
	specs: Record<string, string>;
	sponsored: boolean;
	shop_url?: string;
	summary: string;
}

export interface PromptDef {
	id: string;
	difficulty?: 'easy' | 'medium' | 'hard';
	question: string;
	hint: string;
}

export interface CremalionPoolData {
	prompts: PromptDef[];
	entries: PoolEntry[];
}

export type MatchResult =
	| { status: 'matched'; entry: PoolEntry; matchType: 'exact' | 'alias' | 'fuzzy' }
	| { status: 'already_used'; entry: PoolEntry }
	| { status: 'wrong_prompt'; entry: PoolEntry }
	| { status: 'unverified'; query: string };

export function normalizeTerm(raw: string): string {
	return raw
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/['’`"]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

function compactTerm(normalized: string): string {
	return normalized.replace(/\s+/g, '');
}

function stripLeadingNoise(normalized: string): string {
	return normalized
		.replace(/^(the|a|an|coffea|hario|proceso|process)\s+/i, '')
		.replace(/\s+(coffee|process|method|brewer|fermentation|varietal|cultivar)$/i, '')
		.trim();
}

export function levenshtein(a: string, b: string): number {
	const m = a.length;
	const n = b.length;
	if (m === 0) return n;
	if (n === 0) return m;

	const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
	for (let i = 1; i <= m; i++) {
		let prev = dp[0];
		dp[0] = i;
		for (let j = 1; j <= n; j++) {
			const temp = dp[j];
			if (a[i - 1] === b[j - 1]) {
				dp[j] = prev;
			} else {
				dp[j] = Math.min(prev, dp[j], dp[j - 1]) + 1;
			}
			prev = temp;
		}
	}
	return dp[n];
}

function getCandidateTerms(entry: PoolEntry): { norm: string; isTitle: boolean }[] {
	const baseSlug = entry.slug.split('/').pop() || entry.slug;
	const out: { norm: string; isTitle: boolean }[] = [];
	const push = (val: string, isTitle: boolean) => {
		const norm = normalizeTerm(val);
		if (norm) out.push({ norm, isTitle });
		const stripped = stripLeadingNoise(norm);
		if (stripped && stripped !== norm) out.push({ norm: stripped, isTitle });
	};

	push(entry.title, true);
	push(baseSlug, false);
	for (const alias of entry.aliases) {
		push(alias, false);
	}
	return out;
}

function findExactOrAliasMatch(
	rawQuery: string,
	candidates: PoolEntry[]
): { entry: PoolEntry; matchType: 'exact' | 'alias' } | null {
	const normQuery = normalizeTerm(rawQuery);
	if (!normQuery) return null;
	const strippedQuery = stripLeadingNoise(normQuery);
	const compactQuery = compactTerm(normQuery);
	const compactStripped = compactTerm(strippedQuery);

	// Pass 1: exact normalized title matches take strict priority over umbrella aliases
	for (const entry of candidates) {
		for (const cand of getCandidateTerms(entry)) {
			if (!cand.isTitle) continue;
			if (
				cand.norm === normQuery ||
				cand.norm === strippedQuery ||
				compactTerm(cand.norm) === compactQuery ||
				(compactStripped.length >= 3 && compactTerm(cand.norm) === compactStripped)
			) {
				return { entry, matchType: 'exact' };
			}
		}
	}

	// Pass 2: alias and slug matches
	for (const entry of candidates) {
		for (const cand of getCandidateTerms(entry)) {
			if (cand.isTitle) continue;
			if (
				cand.norm === normQuery ||
				cand.norm === strippedQuery ||
				compactTerm(cand.norm) === compactQuery ||
				(compactStripped.length >= 3 && compactTerm(cand.norm) === compactStripped)
			) {
				return { entry, matchType: 'alias' };
			}
		}
	}

	if (normQuery.length >= 4) {
		const tokenHits: PoolEntry[] = [];
		for (const entry of candidates) {
			const terms = getCandidateTerms(entry);
			const matched = terms.some(
				(t) =>
					t.norm.split(' ').includes(normQuery) ||
					(strippedQuery.length >= 4 && t.norm.split(' ').includes(strippedQuery))
			);
			if (matched) tokenHits.push(entry);
		}
		if (tokenHits.length === 1) {
			return { entry: tokenHits[0], matchType: 'alias' };
		}
	}

	return null;
}

function findFuzzyMatch(
	rawQuery: string,
	candidates: PoolEntry[]
): { entry: PoolEntry; matchType: 'fuzzy' } | null {
	const normQuery = normalizeTerm(rawQuery);
	const compactQuery = compactTerm(normQuery);
	const compactStripped = compactTerm(stripLeadingNoise(normQuery));
	const probe = compactStripped.length >= 4 ? compactStripped : compactQuery;

	if (probe.length < 4) return null;

	// Allow up to 1 typo for 4-5 letter words, up to 2 typos for 6+ letter words
	const maxDist = probe.length >= 6 ? 2 : 1;
	let best: { entry: PoolEntry; dist: number; ratio: number } | null = null;

	for (const entry of candidates) {
		for (const cand of getCandidateTerms(entry)) {
			const cTerm = compactTerm(cand.norm);
			if (!cTerm) continue;
			if (Math.abs(cTerm.length - probe.length) > maxDist) continue;
			const dist = levenshtein(probe, cTerm);
			const allowed = Math.min(maxDist, cTerm.length >= 6 ? 2 : 1);
			if (dist <= allowed) {
				const ratio = dist / Math.max(probe.length, cTerm.length);
				if (!best || dist < best.dist || (dist === best.dist && ratio < best.ratio)) {
					best = { entry, dist, ratio };
				}
			}
		}
	}

	return best ? { entry: best.entry, matchType: 'fuzzy' } : null;
}

export function matchGuessForPrompt(
	rawQuery: string,
	promptId: string,
	allEntries: PoolEntry[],
	options?: {
		eligibleSlugs?: Set<string>;
		usedSlugs?: Set<string>;
	}
): MatchResult {
	const promptEntries = options?.eligibleSlugs
		? allEntries.filter((e) => options.eligibleSlugs!.has(e.slug))
		: allEntries.filter((e) => e.prompts.includes(promptId));

	const checkUsed = (hit: { entry: PoolEntry; matchType: 'exact' | 'alias' | 'fuzzy' }): MatchResult => {
		if (options?.usedSlugs?.has(hit.entry.slug)) {
			return { status: 'already_used', entry: hit.entry };
		}
		return { status: 'matched', entry: hit.entry, matchType: hit.matchType };
	};

	const exactInPrompt = findExactOrAliasMatch(rawQuery, promptEntries);
	if (exactInPrompt) {
		return checkUsed(exactInPrompt);
	}

	const fuzzyInPrompt = findFuzzyMatch(rawQuery, promptEntries);
	if (fuzzyInPrompt) {
		return checkUsed(fuzzyInPrompt);
	}

	const exactElsewhere = findExactOrAliasMatch(rawQuery, allEntries);
	if (exactElsewhere) {
		return { status: 'wrong_prompt', entry: exactElsewhere.entry };
	}

	const fuzzyElsewhere = findFuzzyMatch(rawQuery, allEntries);
	if (fuzzyElsewhere) {
		return { status: 'wrong_prompt', entry: fuzzyElsewhere.entry };
	}

	return { status: 'unverified', query: rawQuery.trim() };
}
