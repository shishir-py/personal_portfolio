/**
 * Pandu's brain: ONE state machine that owns behavior, body physics and facial outputs.
 *
 * The chat/voice layer writes inputs (speech started/ended, thinking, listening),
 * the 3D layer writes pointer input and viewport bounds, and every frame the 3D
 * layer calls `update()` and reads `out` to pose the rig. Nothing else runs its own
 * timers, so behaviors can't fight each other.
 *
 * Priority: FALLING / HURT / RECOVERING  >  DRAGGING  >  TALKING  >  EATING / IDLE
 */

export type PandaState =
  | 'IDLE'
  | 'TALKING'
  | 'EATING'
  | 'DRAGGING'
  | 'HURT'
  | 'FALLING'
  | 'RECOVERING';

export type Expression = 'neutral' | 'happy' | 'surprised' | 'hurt' | 'curious';

export interface Viseme {
  /** jaw opening 0..1 */
  open: number;
  /** lips stretched wide (ee, ih) 0..1 */
  wide: number;
  /** lips rounded (oo, oh, w) 0..1 */
  round: number;
}

/** Anything that can tell the controller which mouth shape the current audio needs. */
export interface VisemeSource {
  /** Returns the viseme for "now", or null when nothing is audible. */
  current(): Viseme | null;
}

export interface Bounds {
  minX: number;
  maxX: number;
  /** floor height (character sits on it) */
  floor: number;
  /** highest y the character's base may reach while staying fully visible */
  maxY: number;
  /** half the visible width, used to keep a fallen (lying) panda on screen */
  halfW: number;
}

export type ImpactSide = 'left' | 'right' | 'floor' | 'ceiling';

const CLOSED: Viseme = { open: 0, wide: 0, round: 0 };

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const damp = (cur: number, target: number, lambda: number, dt: number) =>
  cur + (target - cur) * (1 - Math.exp(-lambda * dt));

/** Map one spoken character to a mouth shape. Good enough for stylized lip sync. */
export function visemeForChar(ch: string): Viseme {
  const c = ch.toLowerCase();
  if ('a'.includes(c)) return { open: 0.95, wide: 0.2, round: 0 };
  if ('h'.includes(c)) return { open: 0.6, wide: 0.1, round: 0 };
  if ('ei'.includes(c) || c === 'y') return { open: 0.45, wide: 0.85, round: 0 };
  if ('ou'.includes(c)) return { open: 0.55, wide: 0, round: 0.95 };
  if (c === 'w' || c === 'q') return { open: 0.25, wide: 0, round: 1 };
  if ('mbp'.includes(c)) return CLOSED;
  if ('fv'.includes(c)) return { open: 0.12, wide: 0.4, round: 0 };
  if (/[a-z0-9]/.test(c)) return { open: 0.32, wide: 0.3, round: 0 }; // t d n l s z k g r j x c ...
  return CLOSED; // spaces and punctuation: lips close briefly
}

export class PandaController {
  /* ----------------------------- state ----------------------------- */
  state: PandaState = 'IDLE';
  stateTime = 0;
  private time = 0;

  /* ----------------------------- inputs ---------------------------- */
  thinking = false;
  listening = false;
  /** true while a reply is in progress (streaming text or queued speech), even between audio chunks */
  replyActive = false;
  /** true only while audio is actually audible */
  speaking = false;
  /** text-only replies (voice muted): animate a talking rhythm instead of audio visemes */
  textTalking = false;
  /** pulses on browser-voice word boundaries (fallback voice) */
  speechPulse = 0;
  visemeSource: VisemeSource | null = null;
  physicsEnabled = true;
  reducedMotion = false;
  /** last pointer position in normalized viewport coords (-1..1), for gaze */
  pointer = { x: 0, y: 0, movedAt: -100 };

  /* ----------------------------- body ------------------------------ */
  bounds: Bounds = { minX: -2, maxX: 2, floor: 0, maxY: 1.5, halfW: 3 };
  pos = { x: 0, y: 0 };
  vel = { x: 0, y: 0 };
  /** body roll (rotation around the view axis), radians */
  tilt = 0;
  private tiltVel = 0;
  private tiltTarget = 0;
  /** squash & stretch springs: positive sy = flattened vertically, positive sx = squeezed horizontally */
  squash = { x: 0, y: 0, vx: 0, vy: 0 };
  private dragTarget: { x: number; y: number } | null = null;
  private dragHistory: { x: number; y: number; t: number }[] = [];
  private airborne = false;
  private fallDir = 1;
  private lastImpactAt = -10;

  /* --------------------------- behavior ---------------------------- */
  private nextIdleEat = rand(7, 12);
  private eatDuration = rand(6, 10);
  private chewBurstEnd = 0;
  private chewPauseEnd = 0;
  private talkEndedAt = -1;
  private gaze = { x: 0, y: 0 };
  private nextGlance = 0;
  private waveUntil = 0;
  private expression: Expression = 'neutral';
  private expressionUntil = 0;
  private hurtStrong = false;

  /* ----------------------------- outputs --------------------------- */
  out = {
    viseme: { ...CLOSED } as Viseme,
    /** 0 = bamboo lowered at the side, 1 = bamboo at the mouth */
    bambooRaise: 0,
    /** 0..1, how much the jaw is chewing right now (eating) */
    chew: 0,
    look: { x: 0, y: 0 },
    expression: 'neutral' as Expression,
    /** 0..1, how much the right arm waves */
    wave: 0,
    /** 0..1, talking gesture amount */
    gesture: 0,
    /** true while the paw-to-chin "thinking" pose should show */
    thinkingPose: false,
    /** eyes squeezed shut (hurt), 0..1 */
    squeeze: 0,
  };

  /* ===================== inputs from chat / voice ===================== */

  greet(seconds = 2.4) {
    this.waveUntil = this.time + seconds;
    this.setExpression('happy', seconds);
  }

  /** Called when audio is actually audible (not when the request starts). */
  onSpeechAudible(on: boolean) {
    this.speaking = on;
    if (on) {
      this.talkEndedAt = -1;
      if (this.canTalk()) this.setState('TALKING');
    }
  }

  setThinking(on: boolean) {
    this.thinking = on;
    if (on && this.state === 'EATING') this.setState('IDLE');
  }

  setListening(on: boolean) {
    this.listening = on;
    if (on && this.state === 'EATING') this.setState('IDLE');
  }

  /* ========================== pointer input ========================== */

  setPointer(nx: number, ny: number) {
    this.pointer.x = nx;
    this.pointer.y = ny;
    this.pointer.movedAt = this.time;
  }

  grab(x: number, y: number) {
    this.dragTarget = { x, y };
    this.dragHistory = [{ x, y, t: performance.now() / 1000 }];
    this.airborne = false;
    this.setState('DRAGGING');
    this.setExpression('surprised', 0.6);
  }

  dragTo(x: number, y: number) {
    if (this.state !== 'DRAGGING' || !this.dragTarget) return;
    this.dragTarget.x = x;
    this.dragTarget.y = y;
    this.dragHistory.push({ x, y, t: performance.now() / 1000 });
    if (this.dragHistory.length > 8) this.dragHistory.shift();
  }

  release() {
    if (this.state !== 'DRAGGING') return;
    // momentum from the last ~100ms of pointer movement, controlled (capped)
    const h = this.dragHistory;
    let vx = 0;
    let vy = 0;
    if (h.length >= 2) {
      const a = h[0];
      const b = h[h.length - 1];
      const dt = Math.max(0.016, b.t - a.t);
      vx = (b.x - a.x) / dt;
      vy = (b.y - a.y) / dt;
    }
    const cap = 18;
    this.vel.x = clamp(vx, -cap, cap) * 0.8;
    this.vel.y = clamp(vy, -cap, cap) * 0.8;
    this.dragTarget = null;
    this.airborne = true;
    this.setState(this.speaking ? 'TALKING' : 'IDLE');
    if (!this.physicsEnabled || this.reducedMotion) {
      this.vel.x = 0;
      this.vel.y = 0;
    }
  }

  get isDragging() {
    return this.state === 'DRAGGING';
  }

  /* ============================ internals ============================ */

  private canTalk() {
    return this.state === 'IDLE' || this.state === 'EATING' || this.state === 'TALKING';
  }

  private setState(s: PandaState) {
    if (this.state === s) return;
    this.state = s;
    this.stateTime = 0;
    if (s === 'EATING') {
      this.eatDuration = rand(6, 10);
      this.chewBurstEnd = this.time + rand(1.4, 2.4);
      this.chewPauseEnd = 0;
    }
    if (s === 'IDLE') this.nextIdleEat = rand(7, 14);
  }

  private setExpression(e: Expression, seconds: number) {
    this.expression = e;
    this.expressionUntil = this.time + seconds;
  }

  private impact(side: ImpactSide, strength: number) {
    if (this.time - this.lastImpactAt < 0.25) return;
    this.lastImpactAt = this.time;

    const k = clamp(strength / 14, 0, 1);
    if (side === 'floor' || side === 'ceiling') this.squash.vy += 6 * k + 1;
    else this.squash.vx += 6 * k + 1;

    if (!this.physicsEnabled || this.reducedMotion || strength < 4) return;

    // kick the body roll away from the wall it hit
    if (side === 'left') this.tiltVel -= 6 * k;
    if (side === 'right') this.tiltVel += 6 * k;

    if (strength >= 10) {
      // strong hit: fall over, away from the wall / in the direction of travel
      this.fallDir =
        side === 'left' ? -1 : side === 'right' ? 1 : this.vel.x !== 0 ? -Math.sign(this.vel.x) : Math.random() < 0.5 ? -1 : 1;
      if (this.state === 'DRAGGING') {
        this.dragTarget = null;
        this.airborne = true;
      }
      this.hurtStrong = true;
      this.setExpression('hurt', 2.2);
      this.setState('FALLING');
    } else {
      this.hurtStrong = false;
      this.setExpression(Math.random() < 0.5 ? 'surprised' : 'hurt', 1.0);
      if (this.state !== 'DRAGGING') this.setState('HURT');
    }
  }

  /* ============================== update ============================== */

  update(dt: number) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    this.stateTime += dt;
    const t = this.time;
    const b = this.bounds;

    /* ---------- behavior transitions (lower-priority states) ---------- */
    switch (this.state) {
      case 'IDLE':
        if (this.speaking || this.textTalking) this.setState('TALKING');
        else if (!this.thinking && !this.listening && !this.replyActive && this.stateTime > this.nextIdleEat && !this.airborne)
          this.setState('EATING');
        break;
      case 'EATING':
        if (this.speaking || this.textTalking) this.setState('TALKING');
        else if (this.stateTime > this.eatDuration) this.setState('IDLE');
        break;
      case 'TALKING':
        if (!this.speaking && !this.textTalking) {
          if (this.replyActive) {
            this.talkEndedAt = -1; // between audio chunks: keep the bamboo down
          } else {
            if (this.talkEndedAt < 0) this.talkEndedAt = t;
            if (t - this.talkEndedAt > 1.1) {
              this.talkEndedAt = -1;
              this.setState('EATING'); // short pause after speech, then a bamboo snack
            }
          }
        }
        break;
      case 'HURT':
        if (this.stateTime > 0.7) this.setState('RECOVERING');
        break;
      case 'FALLING':
        if (this.stateTime > 1.4 && !this.airborne && Math.abs(this.vel.x) < 0.3) {
          this.setState('RECOVERING');
          this.setExpression('curious', 1.2);
        }
        break;
      case 'RECOVERING':
        if (this.stateTime > 1.5 && Math.abs(this.tilt) < 0.05) {
          this.setState(this.speaking || this.textTalking ? 'TALKING' : 'IDLE');
          this.setExpression('happy', 1.2);
        }
        break;
    }

    /* ------------------------------ physics ----------------------------- */
    if (this.state === 'DRAGGING' && this.dragTarget) {
      const tx = clamp(this.dragTarget.x, b.minX - 0.6, b.maxX + 0.6);
      const ty = clamp(this.dragTarget.y, b.floor, b.maxY + 0.4);
      const px = this.pos.x;
      const py = this.pos.y;
      this.pos.x = damp(this.pos.x, tx, 22, dt);
      this.pos.y = damp(this.pos.y, ty, 22, dt);
      this.vel.x = (this.pos.x - px) / dt;
      this.vel.y = (this.pos.y - py) / dt;
      // contact with the viewport edges while dragging
      if (this.pos.x < b.minX) {
        if (this.vel.x < -4) this.impact('left', -this.vel.x);
        this.pos.x = b.minX;
      } else if (this.pos.x > b.maxX) {
        if (this.vel.x > 4) this.impact('right', this.vel.x);
        this.pos.x = b.maxX;
      }
      if (this.pos.y > b.maxY) {
        if (this.vel.y > 4) this.impact('ceiling', this.vel.y);
        this.pos.y = b.maxY;
      }
      if (this.pos.y < b.floor) {
        if (this.vel.y < -6) this.impact('floor', -this.vel.y);
        this.pos.y = b.floor;
      }
      this.tiltTarget = clamp(-this.vel.x * 0.045, -0.55, 0.55);
    } else {
      const free = this.physicsEnabled && !this.reducedMotion;
      if (this.airborne && free) {
        this.vel.y -= 26 * dt; // gravity
        this.pos.x += this.vel.x * dt;
        this.pos.y += this.vel.y * dt;
        if (this.pos.x < b.minX) {
          this.pos.x = b.minX;
          this.impact('left', Math.abs(this.vel.x));
          this.vel.x = Math.abs(this.vel.x) * 0.35;
        } else if (this.pos.x > b.maxX) {
          this.pos.x = b.maxX;
          this.impact('right', Math.abs(this.vel.x));
          this.vel.x = -Math.abs(this.vel.x) * 0.35;
        }
        if (this.pos.y > b.maxY) {
          this.pos.y = b.maxY;
          this.impact('ceiling', Math.abs(this.vel.y));
          this.vel.y = -Math.abs(this.vel.y) * 0.3;
        }
        if (this.pos.y <= b.floor) {
          this.pos.y = b.floor;
          const vy = Math.abs(this.vel.y);
          this.impact('floor', vy + Math.abs(this.vel.x) * 0.25);
          if (vy > 3) this.vel.y = vy * 0.22;
          else {
            this.vel.y = 0;
            this.airborne = false;
          }
        }
        // ground friction when sliding
        if (this.pos.y <= b.floor + 0.01) this.vel.x *= Math.exp(-(this.state === 'FALLING' ? 3 : 7) * dt);
      } else if (this.airborne) {
        // reduced motion / physics off: glide gently back down, no reactions
        this.pos.y = damp(this.pos.y, b.floor, 8, dt);
        if (this.pos.y - b.floor < 0.01) {
          this.pos.y = b.floor;
          this.airborne = false;
        }
      }

      // lying on the floor after a fall: slide to a stop
      if (!this.airborne && this.state === 'FALLING') {
        this.pos.x += this.vel.x * dt;
        this.vel.x *= Math.exp(-4 * dt);
        if (Math.abs(this.vel.x) < 0.05) this.vel.x = 0;
      }
      if (this.state === 'FALLING' || this.state === 'RECOVERING') {
        // lying down the body is ~3.2 units long: keep all of it inside the viewport
        const lie = 3.1 * Math.abs(Math.sin(this.tilt));
        const lo = this.tilt > 0 ? -b.halfW + lie + 0.3 : b.minX;
        const hi = this.tilt < 0 ? b.halfW - lie - 0.3 : b.maxX;
        if (lo > hi) this.pos.x = (lo + hi) / 2;
        else if (this.pos.x < lo) {
          this.pos.x = damp(this.pos.x, lo, 10, dt);
          this.vel.x = Math.max(0, this.vel.x);
        } else if (this.pos.x > hi) {
          this.pos.x = damp(this.pos.x, hi, 10, dt);
          this.vel.x = Math.min(0, this.vel.x);
        }
      }

      // spring-like return to the resting spot once settled (never during a fall)
      if (!this.airborne && this.state !== 'FALLING') {
        const k = this.state === 'RECOVERING' ? 2.2 : 1.2;
        this.pos.x = damp(this.pos.x, 0, k, dt);
        this.vel.x = 0;
      }
      this.pos.x = clamp(this.pos.x, b.minX, b.maxX);
      this.pos.y = clamp(this.pos.y, b.floor, Math.max(b.floor, b.maxY));

      if (this.state === 'FALLING') this.tiltTarget = this.fallDir * 1.32;
      else if (this.airborne) this.tiltTarget = clamp(-this.vel.x * 0.03, -0.4, 0.4);
      else this.tiltTarget = 0;
    }

    // body roll: under-damped spring = a little wobble when getting back up
    const stiffness = this.state === 'FALLING' ? 40 : this.state === 'RECOVERING' ? 28 : 60;
    const damping = this.state === 'RECOVERING' ? 3.2 : 9;
    this.tiltVel += (-(this.tilt - this.tiltTarget) * stiffness - this.tiltVel * damping) * dt;
    this.tilt += this.tiltVel * dt;

    // squash & stretch springs
    const sq = this.squash;
    sq.vx += (-sq.x * 160 - sq.vx * 11) * dt;
    sq.vy += (-sq.y * 160 - sq.vy * 11) * dt;
    sq.x = clamp(sq.x + sq.vx * dt, -0.25, 0.3);
    sq.y = clamp(sq.y + sq.vy * dt, -0.25, 0.3);

    /* ----------------------------- face & arms ---------------------------- */
    const o = this.out;

    // expression
    if (t > this.expressionUntil) this.expression = 'neutral';
    let expr: Expression = this.expression;
    if (expr === 'neutral') {
      if (this.thinking) expr = 'curious';
      else if (this.state === 'EATING' && t < this.chewPauseEnd) expr = 'happy';
    }
    if (this.state === 'FALLING' || (this.state === 'HURT' && this.hurtStrong)) expr = 'hurt';
    o.expression = expr;
    o.squeeze = damp(o.squeeze, expr === 'hurt' ? 1 : 0, 12, dt);

    // bamboo: lowered while talking / dragged / hurt, at the mouth while eating
    let bambooTarget = 0.12;
    if (this.state === 'EATING') bambooTarget = t < this.chewPauseEnd ? 0.72 : 1;
    if (this.state === 'TALKING' || this.state === 'DRAGGING' || this.state === 'HURT' || this.state === 'FALLING' || this.state === 'RECOVERING')
      bambooTarget = 0;
    o.bambooRaise = damp(o.bambooRaise, bambooTarget, 5, dt);

    // chewing in short cycles, with pleased pauses
    let chew = 0;
    if (this.state === 'EATING' && o.bambooRaise > 0.8) {
      if (t > this.chewBurstEnd && t > this.chewPauseEnd) {
        this.chewPauseEnd = t + rand(0.8, 1.6);
        this.chewBurstEnd = this.chewPauseEnd + rand(1.4, 2.6);
      }
      if (t > this.chewPauseEnd) chew = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 3.6);
    }
    o.chew = chew;

    // mouth
    let target: Viseme = CLOSED;
    const fromAudio = this.visemeSource?.current() ?? null;
    if (fromAudio) target = fromAudio;
    else if (this.speaking || this.textTalking) {
      // rhythm fallback (browser voice or text-only): syllable-like motion + word pulses
      const syll = Math.abs(Math.sin(t * 12.5)) * 0.55 + Math.abs(Math.sin(t * 7.1 + 1.3)) * 0.3;
      this.speechPulse = Math.max(0, this.speechPulse - dt * 4);
      target = {
        open: clamp(0.12 + syll * 0.7 + this.speechPulse * 0.4, 0, 1),
        wide: 0.3 + 0.3 * Math.sin(t * 3.3),
        round: Math.max(0, Math.sin(t * 2.1)) * 0.4,
      };
    } else if (chew > 0) {
      target = { open: chew * 0.32, wide: 0.15, round: 0 };
    } else if (expr === 'surprised') {
      target = { open: 0.55, wide: 0, round: 0.9 };
    } else if (expr === 'hurt') {
      target = { open: 0.3, wide: 1, round: 0 };
    }
    const lam = fromAudio ? 28 : 18;
    o.viseme.open = damp(o.viseme.open, target.open, lam, dt);
    o.viseme.wide = damp(o.viseme.wide, target.wide, lam, dt);
    o.viseme.round = damp(o.viseme.round, target.round, lam, dt);

    // gaze: user while talking, bamboo while eating, cursor if it moved recently, else look around
    let lx = 0;
    let ly = 0;
    if (this.state === 'TALKING') {
      lx = this.pointer.x * 0.25;
      ly = this.pointer.y * 0.15;
    } else if (this.state === 'EATING') {
      lx = 0.15;
      ly = -0.25;
    } else if (this.state === 'DRAGGING') {
      lx = clamp(this.vel.x * 0.05, -0.8, 0.8);
      ly = -0.4;
    } else if (t - this.pointer.movedAt < 2.5) {
      lx = this.pointer.x;
      ly = this.pointer.y;
    } else {
      if (t > this.nextGlance) {
        this.gaze = { x: rand(-0.8, 0.8), y: rand(-0.3, 0.5) };
        if (Math.random() < 0.35) this.gaze = { x: 0, y: 0 };
        this.nextGlance = t + rand(1.4, 4);
      }
      lx = this.gaze.x;
      ly = this.gaze.y;
    }
    if (this.thinking) {
      lx = 0.35;
      ly = 0.5;
    }
    o.look.x = damp(o.look.x, lx, 5, dt);
    o.look.y = damp(o.look.y, ly, 5, dt);

    o.wave = damp(o.wave, t < this.waveUntil && this.state !== 'DRAGGING' ? 1 : 0, 8, dt);
    o.gesture = damp(o.gesture, this.state === 'TALKING' ? 1 : 0, 4, dt);
    o.thinkingPose = this.thinking && this.state === 'IDLE';
  }
}
