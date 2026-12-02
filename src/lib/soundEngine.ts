import type { RoastTier } from './coffeeMeta';

/**
 * Pure Web Audio API 8-Bit Sound Engine (zero external audio files).
 * Safely degrades in headless/SSR/muted environments.
 */

class SoundEngine {
	private ctx: AudioContext | null = null;
	private muted = false;

	constructor() {
		if (typeof window !== 'undefined') {
			try {
				this.muted = localStorage.getItem('cremalion-muted') === 'true';
			} catch {
				this.muted = false;
			}
		}
	}

	private ensureContext(): AudioContext | null {
		if (this.muted || typeof window === 'undefined') return null;
		const AudioCtx =
			window.AudioContext ||
			(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AudioCtx) return null;

		if (!this.ctx) {
			this.ctx = new AudioCtx();
		}
		if (this.ctx.state === 'suspended') {
			void this.ctx.resume();
		}
		return this.ctx;
	}

	public isMuted(): boolean {
		return this.muted;
	}

	public setMuted(next: boolean): void {
		this.muted = next;
		if (typeof window !== 'undefined') {
			try {
				localStorage.setItem('cremalion-muted', String(next));
			} catch {
				// Ignore storage access restrictions
			}
		}
	}

	private playTone(
		freq: number,
		duration: number,
		type: OscillatorType,
		delay = 0,
		gainPeak = 0.075,
		endFreq?: number
	): void {
		const ctx = this.ensureContext();
		if (!ctx) return;

		const start = ctx.currentTime + delay;
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();

		osc.type = type;
		osc.frequency.setValueAtTime(freq, start);
		if (endFreq !== undefined) {
			osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
		}

		gain.gain.setValueAtTime(0.001, start);
		gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.008);
		gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

		osc.connect(gain);
		gain.connect(ctx.destination);

		osc.start(start);
		osc.stop(start + duration + 0.01);
	}

	/** Subtle mechanical typewriter key tick */
	public playKeyTick(): void {
		this.playTone(760, 0.022, 'square', 0, 0.025, 520);
	}

	/** 1.6s ascending Roast & Scan sequence matching tier climax */
	public playRoastScan(targetTier: RoastTier): void {
		const tierSteps: RoastTier[] = [
			'Coal',
			'French / Vienna',
			'Full City',
			'City',
			'Nordic',
			'Ultralight',
		];
		const targetIdx = Math.max(0, tierSteps.indexOf(targetTier));
		const scanNotes = [220, 277.18, 329.63, 440, 554.37, 659.25];

		for (let i = 0; i <= targetIdx; i++) {
			this.playTone(scanNotes[i], 0.12, 'square', i * 0.21, 0.045);
		}
		// Mechanical drum clicks during roast scan
		for (let tick = 0; tick < 6; tick++) {
			this.playTone(160 + tick * 25, 0.035, 'triangle', tick * 0.22 + 0.08, 0.03);
		}
	}

	/** Descending low buzz for Coal (10) & French/Vienna (15) traps */
	public playTrapBuzz(): void {
		this.playTone(210, 0.14, 'sawtooth', 0, 0.075, 130);
		this.playTone(145, 0.22, 'sawtooth', 0.11, 0.075, 92);
	}

	/** Warm dual-tone chime for Full City (30) & City (60) hits */
	public playGoodChime(): void {
		this.playTone(523.25, 0.09, 'square', 0, 0.055);
		this.playTone(659.25, 0.16, 'triangle', 0.08, 0.08);
	}

	/** Ascending chiptune arpeggio for Nordic (85) & Ultralight (100) gems */
	public playRareArpeggio(): void {
		const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
		notes.forEach((freq, idx) => {
			this.playTone(
				freq,
				idx === notes.length - 1 ? 0.24 : 0.085,
				'square',
				idx * 0.06,
				0.06
			);
		});
	}

	/** Gentle muted error blip for unrecognized entries */
	public playMissBlip(): void {
		this.playTone(240, 0.09, 'triangle', 0, 0.05, 165);
	}

	/** End-of-run 8-bit fanfare */
	public playVictoryFanfare(): void {
		const melody = [
			{ f: 440, d: 0.09, t: 0 },
			{ f: 554.37, d: 0.09, t: 0.09 },
			{ f: 659.25, d: 0.09, t: 0.18 },
			{ f: 880, d: 0.26, t: 0.27 },
		];
		melody.forEach((n) => this.playTone(n.f, n.d, 'square', n.t, 0.055));
	}
}

export const soundEngine = new SoundEngine();
