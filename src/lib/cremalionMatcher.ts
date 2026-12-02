import type { RoastPoints, RoastTier, WikiCategory } from './coffeeMeta';

export interface PoolEntry {
	slug: string;
	url: string;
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
	question: string;
	hint: string;
}

export interface CremalionPoolData {
	prompts: PromptDef[];
	entries: PoolEntry[];
}

export type MatchResult =
	| { status: 'matched'; entry: PoolEntry; matchType: 'exact' | 'alias' | 'fuzzy' }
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

function levenshtein(a: string, b: string): number {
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

function findBestEntryMatch(
	rawQuery: string,
	candidates: PoolEntry[]
): { entry: PoolEntry; matchType: 'exact' | 'alias' | 'fuzzy' } | null {
	const normQuery = normalizeTerm(rawQuery);
	if (!normQuery) return null;
	const strippedQuery = stripLeadingNoise(normQuery);
	const compactQuery = compactTerm(normQuery);
	const compactStripped = compactTerm(strippedQuery);

	// 1. Exact or compact normalized match against title / slug / aliases
	for (const entry of candidates) {
		for (const cand of getCandidateTerms(entry)) {
			if (
				cand.norm === normQuery ||
				cand.norm === strippedQuery ||
				compactTerm(cand.norm) === compactQuery ||
				(compactStripped.length >= 3 && compactTerm(cand.norm) === compactStripped)
			) {
				return { entry, matchType: cand.isTitle ? 'exact' : 'alias' };
			}
		}
	}

	// 2. Unambiguous prefix or word-contained match for >= 4 character queries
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

	// 3. Fuzzy typo tolerance (Levenshtein <= 1 for len >= 5, <= 2 for len >= 9)
	if (compactQuery.length >= 5) {
		let best: { entry: PoolEntry; dist: number } | null = null;
		const maxDist = compactQuery.length >= 9 ? 2 : 1;

		for (const entry of candidates) {
			for (const cand of getCandidateTerms(entry)) {
				const cTerm = compactTerm(cand.norm);
				if (Math.abs(cTerm.length - compactQuery.length) > maxDist) continue;
				const dist = levenshtein(compactQuery, cTerm);
				if (dist <= maxDist && (!best || dist < best.dist)) {
					best = { entry, dist };
				}
			}
		}

		if (best) {
			return { entry: best.entry, matchType: 'fuzzy' };
		}
	}

	return null;
}

export function matchGuessForPrompt(
	rawQuery: string,
	promptId: string,
	allEntries: PoolEntry[]
): MatchResult {
	const promptEntries = allEntries.filter((e) => e.prompts.includes(promptId));
	const inPrompt = findBestEntryMatch(rawQuery, promptEntries);
	if (inPrompt) {
		return { status: 'matched', entry: inPrompt.entry, matchType: inPrompt.matchType };
	}

	const elsewhere = findBestEntryMatch(rawQuery, allEntries);
	if (elsewhere) {
		return { status: 'wrong_prompt', entry: elsewhere.entry };
	}

	return { status: 'unverified', query: rawQuery.trim() };
}

export function getPromptSuggestions(
	rawQuery: string,
	promptId: string,
	allEntries: PoolEntry[]
): PoolEntry[] {
	const normQuery = normalizeTerm(rawQuery);
	const promptEntries = allEntries.filter((e) => e.prompts.includes(promptId));

	if (!normQuery) {
		return [...promptEntries].sort((a, b) => a.title.localeCompare(b.title)).slice(0, 6);
	}

	return promptEntries
		.filter((entry) => {
			const haystacks = [entry.title, ...entry.aliases, entry.category].map(normalizeTerm);
			return haystacks.some(
				(h) => h.includes(normQuery) || compactTerm(h).includes(compactTerm(normQuery))
			);
		})
		.sort((a, b) => a.title.localeCompare(b.title))
		.slice(0, 6);
}
