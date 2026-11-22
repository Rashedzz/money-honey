/**
 * Zero-Latency Web Audio API Sound Effects & Proactive Attention Engine for Money-Honey
 * Synthesizes crisp, native fintech chimes and proactive attention alerts:
 * 1. playAttentionAlertSound() - Proactive multi-tone attention bell when due payouts/bills exist
 * 2. playDepositSuccessSound() - Uplifting arpeggio chime on money deposit confirmation
 * 3. playNotificationChime() - Soft dual-tone bell for manual test / updates
 * 4. triggerProactiveAttentionAlert() - Automatically rings to get user's attention when alerts exist
 */

const SOUND_ENABLED_KEY = 'mh_sound_effects_enabled';

class SoundEffectsEngine {
  private audioCtx: AudioContext | null = null;
  private isEnabled: boolean = true;
  private lastProactiveAlertCount: number = 0;
  private lastProactiveRingTime: number = 0;
  private pendingUnlockRing: boolean = false;
  private unlockListenerAttached: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const stored = window.localStorage.getItem(SOUND_ENABLED_KEY);
        if (stored !== null) {
          this.isEnabled = stored === 'true';
        }
      } catch (e) {}
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.audioCtx) {
        const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtxClass) {
          this.audioCtx = new AudioCtxClass();
        }
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch (e) {
      return null;
    }
  }

  public isAudioEnabled(): boolean {
    return this.isEnabled;
  }

  public setAudioEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(SOUND_ENABLED_KEY, String(enabled));
      } catch (e) {}
    }
  }

  /**
   * Distinct, clear 2-burst attention bell chime (G5 -> B5 -> D6) to get user's attention automatically
   */
  public playAttentionAlertSound(): boolean {
    if (!this.isEnabled) return false;
    const ctx = this.getAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      return false;
    }

    try {
      const now = ctx.currentTime;
      const notes = [
        // Burst 1
        { freq: 783.99, time: 0.00, dur: 0.14, vol: 0.28 }, // G5
        { freq: 987.77, time: 0.11, dur: 0.14, vol: 0.30 }, // B5
        { freq: 1174.66, time: 0.22, dur: 0.28, vol: 0.32 }, // D6
        // Burst 2 (Attention Repeat)
        { freq: 783.99, time: 0.60, dur: 0.14, vol: 0.28 }, // G5
        { freq: 987.77, time: 0.71, dur: 0.14, vol: 0.30 }, // B5
        { freq: 1318.51, time: 0.82, dur: 0.40, vol: 0.34 }, // E6
      ];

      notes.forEach(({ freq, time, dur, vol }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + time);

        gain.gain.setValueAtTime(0, now + time);
        gain.gain.linearRampToValueAtTime(vol, now + time + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + time + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + time);
        osc.stop(now + time + dur);
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * Automatically triggers an attention sound to alert the user when active financial notifications exist.
   * Handles browser AudioContext autoplay policies by playing immediately if unlocked, or ringing
   * automatically on the very first pointer/touch/key interaction without requiring a bell click.
   */
  public triggerProactiveAttentionAlert(alertCount: number, summaryText?: string): void {
    if (!this.isEnabled || alertCount <= 0) {
      this.pendingUnlockRing = false;
      this.lastProactiveAlertCount = alertCount;
      return;
    }

    const nowMs = Date.now();
    const countIncreased = alertCount > this.lastProactiveAlertCount;
    const cooldownElapsed = nowMs - this.lastProactiveRingTime > 90000; // 90s between proactive reminders

    if (!countIncreased && !cooldownElapsed) {
      return;
    }

    this.lastProactiveAlertCount = alertCount;

    const playedImmediately = this.playAttentionAlertSound();
    if (playedImmediately) {
      this.lastProactiveRingTime = nowMs;
      this.pendingUnlockRing = false;
    } else {
      // Browser suspended AudioContext prior to first gesture — queue automatic ring on first interaction
      this.pendingUnlockRing = true;
      this.attachAutoUnlockListener();
    }

    // Also trigger native browser notification if permission is granted
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        if (window.Notification.permission === 'granted' && summaryText) {
          new window.Notification('Money-Honey Financial Alert', {
            body: summaryText,
            tag: 'mh-financial-alert',
          });
        }
      } catch (e) {}
    }
  }

  private attachAutoUnlockListener(): void {
    if (this.unlockListenerAttached || typeof window === 'undefined') return;
    this.unlockListenerAttached = true;

    const handleFirstInteraction = () => {
      if (!this.pendingUnlockRing) return;
      const ctx = this.getAudioContext();
      if (ctx) {
        ctx
          .resume()
          .then(() => {
            if (this.pendingUnlockRing && this.lastProactiveAlertCount > 0) {
              this.pendingUnlockRing = false;
              this.lastProactiveRingTime = Date.now();
              this.playAttentionAlertSound();
            }
          })
          .catch(() => {});
      }
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
      this.unlockListenerAttached = false;
    };

    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
    window.addEventListener('touchstart', handleFirstInteraction, { passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { passive: true });
  }

  /**
   * Play an uplifting 4-note arpeggio (C5 -> E5 -> G5 -> C6) when money is deposited
   */
  public playDepositSuccessSound(): void {
    if (!this.isEnabled) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [
        { freq: 523.25, time: 0.00, dur: 0.12 }, // C5
        { freq: 659.25, time: 0.09, dur: 0.12 }, // E5
        { freq: 783.99, time: 0.18, dur: 0.15 }, // G5
        { freq: 1046.50, time: 0.28, dur: 0.35 }, // C6
      ];

      notes.forEach(({ freq, time, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + time);

        gain.gain.setValueAtTime(0, now + time);
        gain.gain.linearRampToValueAtTime(0.28, now + time + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + time + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + time);
        osc.stop(now + time + dur);
      });
    } catch (e) {
      console.warn('Sound synthesis error:', e);
    }
  }

  /**
   * Play a clean dual-tone chime (D5 -> A5) for general notifications
   */
  public playNotificationChime(): void {
    if (!this.isEnabled) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [
        { freq: 587.33, time: 0.00, dur: 0.14 }, // D5
        { freq: 880.00, time: 0.10, dur: 0.30 }, // A5
      ];

      notes.forEach(({ freq, time, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + time);

        gain.gain.setValueAtTime(0, now + time);
        gain.gain.linearRampToValueAtTime(0.22, now + time + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + time + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + time);
        osc.stop(now + time + dur);
      });
    } catch (e) {
      console.warn('Notification chime error:', e);
    }
  }

  /**
   * Play a subtle warning / alert chime for approaching due dates
   */
  public playAlertSound(): void {
    this.playAttentionAlertSound();
  }
}

export const SoundService = new SoundEffectsEngine();
