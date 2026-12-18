import type { Rarity } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.08,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, volume = 0.07, filterFreq = 900, delay = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(1.1, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  public slash(comboStep = 0): void {
    const base = 320 + comboStep * 70;
    this.playNoise(0.09, 0.06, 1400 + comboStep * 300);
    this.playTone(base, base * 0.45, 0.08, 'sawtooth', 0.045);
  }

  public spinAttack(): void {
    this.playNoise(0.24, 0.075, 1100);
    this.playTone(260, 560, 0.12, 'sawtooth', 0.05);
    this.playTone(520, 220, 0.16, 'triangle', 0.05, 0.1);
  }

  public hit(crit = false): void {
    if (crit) {
      this.playTone(620, 120, 0.11, 'square', 0.075);
      this.playTone(880, 1320, 0.12, 'triangle', 0.065, 0.02);
    } else {
      this.playTone(190, 75, 0.08, 'square', 0.055);
      this.playNoise(0.05, 0.04, 600);
    }
  }

  public enemyDie(): void {
    this.playTone(220, 68, 0.16, 'sawtooth', 0.055);
    this.playNoise(0.14, 0.055, 500);
  }

  public playerHurt(): void {
    this.playTone(150, 55, 0.18, 'sawtooth', 0.09);
    this.playNoise(0.1, 0.06, 350);
  }

  public dash(): void {
    this.playNoise(0.11, 0.05, 2200);
    this.playTone(420, 180, 0.09, 'triangle', 0.035);
  }

  public coin(): void {
    this.playTone(988, 988, 0.055, 'square', 0.04);
    this.playTone(1319, 1319, 0.09, 'square', 0.04, 0.045);
  }

  public potion(): void {
    this.playTone(392, 523, 0.09, 'sine', 0.06);
    this.playTone(523, 659, 0.1, 'sine', 0.06, 0.07);
    this.playTone(659, 784, 0.14, 'triangle', 0.06, 0.14);
  }

  public potBreak(): void {
    this.playNoise(0.09, 0.06, 1700);
    this.playTone(280, 110, 0.07, 'triangle', 0.045);
  }

  public chestOpen(): void {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => {
      this.playTone(n, n, 0.11, 'square', 0.045, i * 0.06);
    });
  }

  public lootPickup(rarity: Rarity): void {
    if (rarity === 'legendary') {
      [523, 659, 784, 1047, 1319].forEach((n, i) => this.playTone(n, n, 0.16, 'triangle', 0.065, i * 0.06));
    } else if (rarity === 'epic') {
      [440, 554, 659, 880].forEach((n, i) => this.playTone(n, n, 0.13, 'triangle', 0.055, i * 0.055));
    } else if (rarity === 'rare') {
      [392, 523, 659].forEach((n, i) => this.playTone(n, n, 0.1, 'triangle', 0.05, i * 0.05));
    } else {
      this.playTone(440, 554, 0.08, 'triangle', 0.04);
    }
  }

  public equip(): void {
    this.playTone(300, 480, 0.06, 'square', 0.04);
    this.playTone(620, 620, 0.06, 'triangle', 0.04, 0.05);
  }

  public sell(): void {
    this.playTone(784, 784, 0.05, 'square', 0.035);
    this.playTone(1047, 1047, 0.09, 'square', 0.035, 0.045);
  }

  public levelUp(): void {
    const seq = [392, 523, 659, 784, 1047];
    seq.forEach((n, i) => this.playTone(n, n, 0.15, 'square', 0.05, i * 0.075));
  }

  public bossRoar(): void {
    this.playTone(110, 48, 0.45, 'sawtooth', 0.095);
    this.playNoise(0.35, 0.065, 280, 0.04);
  }

  public bossDefeat(): void {
    const seq = [262, 330, 392, 523, 659, 784, 1047];
    seq.forEach((n, i) => this.playTone(n, n, 0.22, 'triangle', 0.07, i * 0.085));
  }

  public portalEnter(): void {
    this.playTone(220, 660, 0.28, 'sine', 0.065);
    this.playTone(330, 880, 0.32, 'triangle', 0.05, 0.08);
  }

  public uiClick(): void {
    this.playTone(540, 680, 0.04, 'triangle', 0.035);
  }

  public projectileShoot(): void {
    this.playTone(460, 190, 0.1, 'sawtooth', 0.03);
  }

  public explosion(): void {
    this.playNoise(0.28, 0.085, 340);
    this.playTone(130, 42, 0.26, 'sawtooth', 0.075);
  }

  public burningSlayCharge(): void {
    this.playNoise(0.22, 0.055, 750);
    this.playTone(190, 520, 0.2, 'sawtooth', 0.055);
  }

  public burningSlaySlam(): void {
    this.playNoise(0.36, 0.11, 480);
    this.playTone(170, 45, 0.32, 'sawtooth', 0.095);
    this.playTone(320, 95, 0.22, 'triangle', 0.07, 0.03);
    this.playNoise(0.24, 0.06, 1500, 0.05);
  }

  public meteorWhoosh(): void {
    this.playNoise(0.52, 0.085, 620);
    this.playTone(380, 95, 0.5, 'sawtooth', 0.055);
    this.playTone(210, 75, 0.48, 'triangle', 0.045, 0.04);
  }

  public meteorImpact(): void {
    this.playNoise(0.58, 0.14, 290);
    this.playTone(125, 34, 0.52, 'sawtooth', 0.12);
    this.playTone(220, 52, 0.4, 'square', 0.07, 0.02);
    this.playNoise(0.38, 0.08, 1200, 0.04);
  }
}

export const sound = new SoundEngine();
