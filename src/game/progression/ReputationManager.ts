import type {
  CleanlinessSnapshot,
  EmployeeRole,
  ProductStockSummary,
  ReputationEvent,
  ReputationEventSource,
  ReputationSnapshot,
  ReputationTrend,
  UpgradeEffectModifiers,
} from '../types';

export interface ReputationSerializedState {
  score: number;
  recentChanges: ReputationEvent[];
  nextEventSeq: number;
}

const DEFAULT_REPUTATION = 50;
const MAX_RECENT_EVENTS = 24;

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v * 10) / 10));
}

function roundDelta(v: number): number {
  return Math.round(v * 10) / 10;
}

function isValidSource(v: unknown): v is ReputationEventSource {
  return (
    v === 'transaction' ||
    v === 'queue_wait' ||
    v === 'shelf_stock' ||
    v === 'cleanliness' ||
    v === 'employee_service'
  );
}

/**
 * Tracks live Store Reputation (0–100) driven strictly by real gameplay events:
 * completed customer transactions, actual queue wait times, shelf stock coverage,
 * floor cleanliness, and employee service completions.
 */
export class ReputationManager {
  private score = DEFAULT_REPUTATION;
  private recentChanges: ReputationEvent[] = [];
  private nextEventSeq = 1;

  private positiveFactors: string[] = ['Store open and welcoming shoppers'];
  private negativeFactors: string[] = [];

  private conditionEvalTimer = 14;
  private employeeRepCooldown = 0;

  public getScore(): number {
    return this.score;
  }

  public getSnapshot(): ReputationSnapshot {
    return {
      score: Math.round(this.score),
      trend: this.computeTrend(),
      positiveFactors: [...this.positiveFactors],
      negativeFactors: [...this.negativeFactors],
      recentChanges: this.recentChanges.map((e) => ({ ...e })),
    };
  }

  private computeTrend(): ReputationTrend {
    if (this.recentChanges.length === 0) return 'steady';
    const sample = this.recentChanges.slice(0, 6);
    let net = 0;
    for (const ev of sample) net += ev.delta;
    if (net >= 0.75) return 'rising';
    if (net <= -0.75) return 'falling';
    return 'steady';
  }

  private applyChange(
    delta: number,
    reason: string,
    source: ReputationEventSource,
    day: number,
    formattedTime: string
  ): boolean {
    const cleanDelta = roundDelta(delta);
    if (cleanDelta === 0) return false;

    const prev = this.score;
    this.score = clampScore(this.score + cleanDelta);
    const actualDelta = roundDelta(this.score - prev);

    // Always record meaningful event even if already pegged at 100/0 so player sees feedback
    const entry: ReputationEvent = {
      id: `rep-${this.nextEventSeq++}`,
      day,
      formattedTime,
      delta: actualDelta !== 0 ? actualDelta : cleanDelta,
      reason,
      source,
    };

    this.recentChanges.unshift(entry);
    if (this.recentChanges.length > MAX_RECENT_EVENTS) {
      this.recentChanges.length = MAX_RECENT_EVENTS;
    }

    return true;
  }

  /**
   * Called strictly after a real customer checkout transaction completes.
   */
  public recordCompletedTransaction(params: {
    day: number;
    formattedTime: string;
    waitSeconds: number;
    cleanlinessScore: number;
    itemCount: number;
    modifiers: UpgradeEffectModifiers;
  }): boolean {
    const { day, formattedTime, waitSeconds, cleanlinessScore, itemCount, modifiers } = params;

    const fastThreshold = 18 + modifiers.queueWaitGraceBonusSeconds * 0.35;
    const slowThreshold = 38 + modifiers.queueWaitGraceBonusSeconds;

    let rawDelta = 1.4;
    const notes: string[] = [];

    if (waitSeconds <= fastThreshold) {
      rawDelta += 0.5;
      notes.push('fast checkout');
    } else if (waitSeconds > slowThreshold) {
      rawDelta -= 0.8 * modifiers.negativeRepMultiplier;
      notes.push('long wait');
    }

    if (cleanlinessScore >= 90) {
      rawDelta += 0.35;
      notes.push('clean store');
    } else if (cleanlinessScore < 65) {
      rawDelta -= 0.45 * modifiers.negativeRepMultiplier;
      notes.push('messy aisles');
    }

    if (itemCount >= 4) {
      rawDelta += 0.25;
      notes.push('full basket');
    }

    const scaled =
      rawDelta >= 0
        ? rawDelta * modifiers.positiveRepMultiplier
        : rawDelta * modifiers.negativeRepMultiplier;

    const reason =
      notes.length > 0
        ? `Checkout completed (${notes.join(', ')})`
        : 'Customer checkout completed';

    return this.applyChange(scaled, reason, 'transaction', day, formattedTime);
  }

  /**
   * Called when an employee completes a real service task (cleaning, restocking, checkout, etc.).
   * Throttled so staff service contributes steady, realistic reputation growth.
   */
  public recordEmployeeServiceTask(params: {
    day: number;
    formattedTime: string;
    role: EmployeeRole;
    modifiers: UpgradeEffectModifiers;
  }): boolean {
    if (this.employeeRepCooldown > 0) return false;
    this.employeeRepCooldown = 16;

    const roleLabel =
      params.role === 'CASHIER'
        ? 'Cashier'
        : params.role === 'SHELF_STOCKER'
          ? 'Shelf Stocker'
          : params.role === 'CLEANER'
            ? 'Cleaner'
            : params.role === 'WAREHOUSE_WORKER'
              ? 'Warehouse Worker'
              : 'Store Manager';

    const delta = 0.35 * params.modifiers.positiveRepMultiplier;
    return this.applyChange(
      delta,
      `${roleLabel} kept store operations running smoothly`,
      'employee_service',
      params.day,
      params.formattedTime
    );
  }

  /**
   * Evaluates live store conditions (stock coverage, queue wait time, cleanliness)
   * to keep positive/negative factor lists accurate and apply periodic real-time adjustments.
   */
  public evaluateStoreConditions(params: {
    dt: number;
    storeOpen: boolean;
    day: number;
    formattedTime: string;
    stockSummaries: ProductStockSummary[];
    cleanliness: CleanlinessSnapshot;
    queueWaitMetrics: { maxWaitSeconds: number; avgWaitSeconds: number; waitingCount: number };
    activeCustomerCount: number;
    activeEmployeeCount: number;
    modifiers: UpgradeEffectModifiers;
  }): boolean {
    const {
      dt,
      storeOpen,
      day,
      formattedTime,
      stockSummaries,
      cleanliness,
      queueWaitMetrics,
      activeCustomerCount,
      activeEmployeeCount,
      modifiers,
    } = params;

    if (this.employeeRepCooldown > 0) {
      this.employeeRepCooldown = Math.max(0, this.employeeRepCooldown - dt);
    }

    const totalCatalog = stockSummaries.length;
    let stockedProducts = 0;
    for (const s of stockSummaries) {
      if (s.shelfQuantity > 0) stockedProducts += 1;
    }

    const queueWarnThreshold = 28 + modifiers.queueWaitGraceBonusSeconds;

    // Live real-data factor breakdown
    const positives: string[] = [];
    const negatives: string[] = [];

    if (stockedProducts >= Math.max(8, Math.floor(totalCatalog * 0.75))) {
      positives.push(`Strong shelf variety (${stockedProducts}/${totalCatalog} products stocked)`);
    } else if (stockedProducts === 0) {
      negatives.push('No products currently stocked on retail shelves');
    } else if (stockedProducts <= 3) {
      negatives.push(`Limited shelf selection (${stockedProducts}/${totalCatalog} products stocked)`);
    }

    if (cleanliness.score >= 90) {
      positives.push(`Spotless retail floor (${cleanliness.score}% cleanliness)`);
    } else if (cleanliness.score < 70) {
      negatives.push(`Floor needs cleaning (${cleanliness.score}% · ${cleanliness.litterCount} litter)`);
    }

    if (queueWaitMetrics.waitingCount > 0 && queueWaitMetrics.maxWaitSeconds > queueWarnThreshold) {
      negatives.push(
        `Slow checkout line (${Math.round(queueWaitMetrics.maxWaitSeconds)}s longest wait)`
      );
    } else if (storeOpen && queueWaitMetrics.waitingCount <= 2) {
      positives.push('Checkout queue moving smoothly');
    }

    if (activeEmployeeCount > 0) {
      positives.push(`Staff on duty (${activeEmployeeCount} active employee${activeEmployeeCount === 1 ? '' : 's'})`);
    }

    if (modifiers.decorLightingLevel + modifiers.decorFloorLevel + modifiers.decorWallsLevel + modifiers.decorExtrasLevel > 0) {
      positives.push('Upgraded store atmosphere & presentation');
    }

    this.positiveFactors = positives;
    this.negativeFactors = negatives;

    if (!storeOpen) return false;

    this.conditionEvalTimer -= dt;
    if (this.conditionEvalTimer > 0) return false;
    this.conditionEvalTimer = 18;

    let changed = false;

    if (queueWaitMetrics.waitingCount > 0 && queueWaitMetrics.maxWaitSeconds > queueWarnThreshold) {
      const penalty = -1.3 * modifiers.negativeRepMultiplier;
      changed =
        this.applyChange(
          penalty,
          `Shoppers waited over ${Math.round(queueWaitMetrics.maxWaitSeconds)}s in checkout queue`,
          'queue_wait',
          day,
          formattedTime
        ) || changed;
    } else if (cleanliness.score < 70) {
      const penalty = -1.0 * modifiers.negativeRepMultiplier;
      changed =
        this.applyChange(
          penalty,
          `Unclean store aisles (${cleanliness.score}% cleanliness)`,
          'cleanliness',
          day,
          formattedTime
        ) || changed;
    } else if (stockedProducts === 0 && activeCustomerCount > 0) {
      const penalty = -1.2 * modifiers.negativeRepMultiplier;
      changed =
        this.applyChange(
          penalty,
          'Customers found empty retail shelves',
          'shelf_stock',
          day,
          formattedTime
        ) || changed;
    } else if (
      stockedProducts >= 8 &&
      cleanliness.score >= 92 &&
      activeCustomerCount > 0 &&
      queueWaitMetrics.maxWaitSeconds <= 20
    ) {
      const bonus = 0.4 * modifiers.positiveRepMultiplier;
      changed =
        this.applyChange(
          bonus,
          'Well-stocked shelves & spotless aisles delighted shoppers',
          'shelf_stock',
          day,
          formattedTime
        ) || changed;
    }

    return changed;
  }

  public serialize(): ReputationSerializedState {
    return {
      score: this.score,
      recentChanges: this.recentChanges.map((e) => ({ ...e })),
      nextEventSeq: this.nextEventSeq,
    };
  }

  public hydrate(data: unknown): void {
    if (!data || typeof data !== 'object') return;
    const raw = data as Partial<ReputationSerializedState>;

    if (typeof raw.score === 'number' && Number.isFinite(raw.score)) {
      this.score = clampScore(raw.score);
    }

    if (typeof raw.nextEventSeq === 'number' && Number.isFinite(raw.nextEventSeq) && raw.nextEventSeq >= 1) {
      this.nextEventSeq = Math.floor(raw.nextEventSeq);
    }

    if (Array.isArray(raw.recentChanges)) {
      const valid: ReputationEvent[] = [];
      for (const item of raw.recentChanges.slice(0, MAX_RECENT_EVENTS)) {
        if (!item || typeof item !== 'object') continue;
        const ev = item as Partial<ReputationEvent>;
        if (
          typeof ev.id === 'string' &&
          typeof ev.day === 'number' &&
          Number.isFinite(ev.day) &&
          typeof ev.formattedTime === 'string' &&
          typeof ev.delta === 'number' &&
          Number.isFinite(ev.delta) &&
          typeof ev.reason === 'string' &&
          isValidSource(ev.source)
        ) {
          valid.push({
            id: ev.id,
            day: Math.max(1, Math.floor(ev.day)),
            formattedTime: ev.formattedTime,
            delta: roundDelta(ev.delta),
            reason: ev.reason,
            source: ev.source,
          });
        }
      }
      this.recentChanges = valid;
    }
  }
}
