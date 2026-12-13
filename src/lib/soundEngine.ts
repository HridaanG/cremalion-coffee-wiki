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

	/** ~1.1s ascending Roast & Scan sequence matching Agtron sweep */
	public playRoastScan(targetTier: RoastTier): void {
		const tierSteps: RoastTier[] = [
			'Green Bean',
			'Coal',
			'French',
			'Medium-Dark',
			'City',
			'Nordic',
			'Ultralight',
		];
		const targetIdx = Math.max(1, tierSteps.indexOf(targetTier));
		const scanNotes = [196, 233.08, 277.18, 349.23, 440, 554.37, 659.25];
		const stepDelay = Math.min(0.18, 0.95 / Math.max(1, targetIdx));

		for (let i = 1; i <= targetIdx; i++) {
			this.playTone(scanNotes[i], 0.11, 'square', (i - 1) * stepDelay, 0.04);
		}
		// Subtle mechanical drum ticks during the 1.1s sweep
		for (let tick = 0; tick < 5; tick++) {
			this.playTone(170 + tick * 28, 0.03, 'triangle', tick * 0.21 + 0.04, 0.025);
		}
	}

	/** Soft first-crack drum tick during final 6 seconds of scorch timer */
	public playScorchTick(secondsLeft: number): void {
		const urgencyFreq = 460 + Math.max(0, 6 - secondsLeft) * 55;
		this.playTone(urgencyFreq, 0.035, 'triangle', 0, 0.032, urgencyFreq * 0.78);
	}

	/** Descending low buzz for Green Bean (0), Coal (10) & French (15) traps */
	public playTrapBuzz(): void {
		this.playTone(210, 0.14, 'sawtooth', 0, 0.075, 130);
		this.playTone(145, 0.22, 'sawtooth', 0.11, 0.075, 92);
	}

	/** Warm dual-tone chime for Medium-Dark (30) & City (60) hits */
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

	/** Final slam sound when the 1.4s kinetic reveal lands */
	public playTierSlam(tier: RoastTier): void {
		if (tier === 'Green Bean') {
			this.playMissBlip();
		} else if (tier === 'Coal' || tier === 'French') {
			this.playTrapBuzz();
		} else if (tier === 'Nordic' || tier === 'Ultralight') {
			this.playRareArpeggio();
		} else {
			this.playGoodChime();
		}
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
