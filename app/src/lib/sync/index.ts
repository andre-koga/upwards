import {
  supabase,
  getCachedUserId,
  isSupabaseConfigured,
} from "@/lib/supabase";
import {
  getErrorMessage,
  logError,
  ERROR_MESSAGES,
  isTransientNetworkError,
} from "@/lib/error-utils";
import {
  loadLastServerSyncAt,
  loadLastSignedInUserId,
  clearLastServerSyncAt,
  loadLastAppliedSequence,
  advanceLastAppliedSequence,
  loadSyncProtocolV2,
  saveSyncProtocolV2,
  saveLastServerSyncAt,
  clearSyncProtocolV2,
  loadLastDataEpoch,
  saveLastDataEpoch,
  clearLastDataEpoch,
} from "./sync-storage";
import {
  DEBOUNCE_SYNC_MS,
  REMOTE_DEBOUNCE_SYNC_MS,
  DEFAULT_PERIODIC_SYNC_MS,
  MAX_CHAINED_SYNCS,
} from "./sync-constants";
import {
  pushPendingOperations,
  pullAndApplyOperations,
} from "./sync-operations";
import { recordSyncIssue, resolveOpenSyncErrors } from "./sync-issues-store";
import { touchLocalDevice } from "./device-id";
import { getLocalSyncSafetyStatus, hasServerSyncedRows } from "./unsynced-data";
import {
  subscribeToRemoteSyncOperations,
  unsubscribeFromRemoteSyncOperations,
} from "./realtime-sync";
import { syncDeviceRegistry } from "./remote-device-sync";
import { registerSyncScheduler, clearSyncScheduler } from "./sync-scheduler";
import { recordBreadcrumb } from "@/lib/breadcrumbs";
import { pullAndApplySnapshot } from "./snapshot-sync";
import { hydrateGoalRecords } from "./goal-snapshot";
import {
  getObservedDataEpoch,
  isClientOutdatedError,
  requeueClientOutdatedOperations,
} from "./release-gate";

export interface PushBeforeSignOutResult {
  success: boolean;
  pendingCount: number;
  unsyncedRowCount: number;
  pushFailed: boolean;
}

export interface SyncState {
  isSyncing: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  /** Incremented each time local data is wiped; subscribers can reload on change. */
  localDataVersion: number;
  /**
   * The server rejected this build's sync protocol. Sync stops until the app
   * reloads into a newer build; pending operations stay queued on the device.
   */
  updateRequired: boolean;
}

type StateListener = (state: SyncState) => void;

class SyncEngine {
  private state: SyncState = {
    isSyncing: false,
    lastSyncAt: loadLastServerSyncAt(),
    lastError: null,
    localDataVersion: 0,
    updateRequired: false,
  };
  private listeners = new Set<StateListener>();
  private syncInterval: ReturnType<typeof setInterval> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private onlineHandler: (() => void) | null = null;
  private visibilityHandler: (() => void) | null = null;
  private pageShowHandler: (() => void) | null = null;
  private realtimeUnsubscribe: (() => void) | null = null;
  private periodicIntervalMs = DEFAULT_PERIODIC_SYNC_MS;
  private isAutoSyncEnabled = false;
  private pendingResync = false;
  private hydratedGoalsFor: string | null = null;
  private followUpSyncChain = 0;
  private lastTriggeredSyncMs = 0;
  private static readonly FOCUS_SYNC_THROTTLE_MS = 60_000;

  getState(): SyncState {
    return this.state;
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private setState(patch: Partial<SyncState>): void {
    if (patch.lastError && typeof patch.lastError === "string") {
      if (!isTransientNetworkError(patch.lastError)) {
        void recordSyncIssue({
          kind: "error",
          title: "Sync error",
          detail: patch.lastError,
          account_id: getCachedUserId(),
        });
      }
    }
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l(this.state));
  }

  private clearDebounceTimer(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  private runTriggeredSync(): void {
    this.clearDebounceTimer();
    this.resetPeriodicInterval();
    this.lastTriggeredSyncMs = Date.now();
    void this.sync();
  }

  private runThrottledSync(): void {
    const elapsed = Date.now() - this.lastTriggeredSyncMs;
    if (elapsed < SyncEngine.FOCUS_SYNC_THROTTLE_MS) return;
    this.runTriggeredSync();
  }

  scheduleDebouncedSync(): void {
    this.scheduleDebouncedSyncIn(DEBOUNCE_SYNC_MS);
  }

  private scheduleRemoteDebouncedSync(): void {
    this.scheduleDebouncedSyncIn(REMOTE_DEBOUNCE_SYNC_MS);
  }

  private scheduleDebouncedSyncIn(delayMs: number): void {
    if (!this.isAutoSyncEnabled) return;

    this.clearDebounceTimer();

    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.runTriggeredSync();
    }, delayMs);
  }

  private resetPeriodicInterval(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }

    if (!this.isAutoSyncEnabled) return;

    this.syncInterval = setInterval(
      () => this.runTriggeredSync(),
      this.periodicIntervalMs
    );
  }

  private canSync(): boolean {
    if (!isSupabaseConfigured || !supabase) return false;
    if (!getCachedUserId()) return false;
    const owner = loadLastSignedInUserId();
    if (owner && owner !== getCachedUserId()) return false;
    if (this.state.updateRequired) return false;
    return true;
  }

  private enterUpdateRequired(): void {
    this.clearDebounceTimer();
    this.pendingResync = false;
    this.setState({ updateRequired: true, lastError: null });
    // The heartbeat is a plain table write, not a gated RPC, so the stuck
    // device still reports its protocol and pending count.
    const userId = getCachedUserId();
    if (userId) void syncDeviceRegistry(userId);
  }

  /**
   * A server-side data migration bumped `app_config.data_epoch`. Push first,
   * then re-read the server: the snapshot treats the server as authoritative,
   * so it must not run while this device holds data the server never accepted.
   * Until that holds the epoch stays unadopted and the next sync retries.
   */
  private async adoptNewerDataEpoch(): Promise<void> {
    const observed = getObservedDataEpoch();
    if (observed == null || observed <= loadLastDataEpoch()) return;

    const pushResult = await pushPendingOperations();
    if (pushResult.skipped || pushResult.failed) return;
    const safety = await getLocalSyncSafetyStatus();
    if (safety.hasUnsyncedData) {
      console.warn(
        "[sync] data epoch changed; waiting for unsynced changes before refreshing"
      );
      return;
    }

    const snapshot = await pullAndApplySnapshot();
    if (snapshot.skipped) return;
    if (snapshot.sequence != null) {
      advanceLastAppliedSequence(snapshot.sequence);
    }
    saveLastDataEpoch(snapshot.dataEpoch ?? observed);
  }

  async push(): Promise<{ failedTables: string[] }> {
    if (!this.canSync()) return { failedTables: [] };
    try {
      const result = await pushPendingOperations();
      return { failedTables: result.failed ? ["sync_operations"] : [] };
    } catch (err) {
      if (!isClientOutdatedError(err)) throw err;
      this.enterUpdateRequired();
      return { failedTables: ["sync_operations"] };
    }
  }

  async pull(): Promise<void> {
    if (!this.canSync()) return;
    let pullOpsResult;
    try {
      pullOpsResult = await pullAndApplyOperations(loadLastAppliedSequence());
    } catch (err) {
      if (!isClientOutdatedError(err)) throw err;
      this.enterUpdateRequired();
      return;
    }
    if (pullOpsResult.skipped !== true && pullOpsResult.maxSequence != null) {
      advanceLastAppliedSequence(pullOpsResult.maxSequence);
    }
    if (pullOpsResult.hasMore) this.pendingResync = true;
    const userId = getCachedUserId();
    if (userId) {
      void touchLocalDevice(userId);
      void syncDeviceRegistry(userId);
    }
  }

  /**
   * The cursor and flags live in localStorage and the rows in IndexedDB, and the
   * browser can lose one without the other. A cursor that says "caught up" over
   * a database holding nothing from the server would make every pull start after
   * data this device no longer has, so the account would stay empty. Dropping the
   * flag sends the next bootstrap back to the snapshot, behind the same
   * unsynced-data gate as any first download.
   */
  private async dropStaleBootstrapFlag(): Promise<void> {
    if (!loadSyncProtocolV2() || loadLastAppliedSequence() === 0) return;
    if (await hasServerSyncedRows()) return;
    recordBreadcrumb("bootstrap.flag_dropped", {
      syncCursor: loadLastAppliedSequence(),
    });
    clearSyncProtocolV2();
  }

  private async bootstrapProtocolV2(): Promise<boolean> {
    if (loadSyncProtocolV2()) return true;
    const pushResult = await pushPendingOperations();
    if (pushResult.skipped) return false;
    if (pushResult.failed) return false;
    // Same reasoning as the sign-out gate: the snapshot apply that follows treats
    // the server as authoritative, so it must not run while this device still
    // holds data the server never accepted.
    const safety = await getLocalSyncSafetyStatus();
    if (safety.hasUnsyncedData) return false;
    const snapshot = await pullAndApplySnapshot();
    if (snapshot.skipped) return false;
    if (snapshot.sequence != null) {
      advanceLastAppliedSequence(snapshot.sequence);
    }
    if (snapshot.dataEpoch != null) saveLastDataEpoch(snapshot.dataEpoch);
    saveSyncProtocolV2();
    saveLastServerSyncAt(new Date().toISOString());
    this.setState({ lastSyncAt: new Date().toISOString() });
    return true;
  }

  async sync(): Promise<void> {
    if (!this.canSync()) return;
    if (this.state.isSyncing) {
      this.pendingResync = true;
      return;
    }

    this.setState({ isSyncing: true, lastError: null });
    let interruptedTransiently = false;
    try {
      await requeueClientOutdatedOperations();
      await this.dropStaleBootstrapFlag();
      const alreadyV2 = loadSyncProtocolV2();
      const bootstrapped = await this.bootstrapProtocolV2();
      if (!alreadyV2 && !bootstrapped) recordBreadcrumb("bootstrap.incomplete");
      const pushOpsResult = await pushPendingOperations();
      if (pushOpsResult.skipped === true) {
        const msg =
          "Cloud sync is unavailable. Update the app or try again later.";
        logError("Sync ops RPC missing", new Error(msg));
        this.setState({ lastError: msg });
        return;
      }

      if (pushOpsResult.failed && pushOpsResult.transient) {
        interruptedTransiently = true;
      } else if (pushOpsResult.failed) {
        const msg = pushOpsResult.perOpRejection
          ? "The server rejected some changes. They are still saved on this device — open Sync issues for details."
          : "Some pending changes could not be uploaded. Try syncing again.";
        logError("Sync ops push failed", new Error(msg));
        this.setState({ lastError: msg });
      }

      const shouldPullIncrementally = alreadyV2 || !bootstrapped;
      if (shouldPullIncrementally) {
        const pullOpsResult = await pullAndApplyOperations(
          loadLastAppliedSequence()
        );
        if (pullOpsResult.skipped === true) {
          const msg =
            "Cloud sync is unavailable. Update the app or try again later.";
          logError("Sync ops RPC missing", new Error(msg));
          this.setState({ lastError: msg });
          return;
        }
        if (pullOpsResult.maxSequence != null) {
          advanceLastAppliedSequence(pullOpsResult.maxSequence);
        }
        if (pullOpsResult.hasMore) this.pendingResync = true;
      }

      await this.adoptNewerDataEpoch();
      const goalAccount = getCachedUserId();
      if (goalAccount && this.hydratedGoalsFor !== goalAccount) {
        const hydrated = await hydrateGoalRecords(goalAccount);
        if (hydrated && getCachedUserId() === goalAccount)
          this.hydratedGoalsFor = goalAccount;
      }

      const userId = getCachedUserId();
      if (userId) {
        void touchLocalDevice(userId);
        void syncDeviceRegistry(userId);
      }
      this.setState({ lastSyncAt: new Date().toISOString() });
      saveLastServerSyncAt(this.state.lastSyncAt ?? new Date().toISOString());
    } catch (err) {
      if (isClientOutdatedError(err)) {
        this.enterUpdateRequired();
      } else if (isTransientNetworkError(err)) {
        interruptedTransiently = true;
        console.warn("[sync] interrupted (transient):", err);
        // Transient failures are deliberately kept out of Sync issues, so this
        // is the only record that a sync did not finish.
        recordBreadcrumb("sync.transient", { message: getErrorMessage(err) });
      } else {
        const msg = getErrorMessage(err, ERROR_MESSAGES.SYNC);
        logError("Sync failed", err);
        this.setState({ lastError: msg });
      }
    } finally {
      this.setState({ isSyncing: false });

      const cleanSync =
        !this.state.lastError && !interruptedTransiently && this.canSync();
      if (cleanSync) {
        try {
          await resolveOpenSyncErrors();
        } catch (cleanupErr) {
          console.warn("[sync] post-sync cleanup failed:", cleanupErr);
        }
      }

      const needsAnother = this.pendingResync;
      this.pendingResync = false;

      if (needsAnother && this.canSync()) {
        this.followUpSyncChain += 1;
        if (this.followUpSyncChain > MAX_CHAINED_SYNCS) {
          console.warn(
            "[sync] stopped follow-up sync chain: max depth reached"
          );
          this.followUpSyncChain = 0;
        } else {
          void this.sync();
        }
      } else {
        this.followUpSyncChain = 0;
      }
    }
  }

  /**
   * Pushes everything before sign-out and reports whether it is safe to wipe.
   *
   * Sign-out ends in clearLocalSyncData(), which clears every synced table *and*
   * the pending-op queue. So this gate is the last thing standing between a
   * rejected write and permanent loss, and it has to ask "does this device hold
   * data the server lacks", not "is the queue empty". It previously counted only
   * status `pending`; a rejected op is `failed`, so the count read zero and the
   * wipe proceeded.
   */
  async pushBeforeSignOut(): Promise<PushBeforeSignOutResult> {
    let pushFailed = false;
    try {
      const pushOpsResult = await pushPendingOperations();
      if (pushOpsResult.failed || pushOpsResult.skipped) {
        pushFailed = true;
      }
    } catch (err) {
      pushFailed = true;
      console.warn("[sync] pushBeforeSignOut failed:", err);
    }

    const safety = await getLocalSyncSafetyStatus();

    return {
      success: !pushFailed && !safety.hasUnsyncedData,
      pendingCount: safety.pendingOpCount,
      unsyncedRowCount: safety.unsyncedRowCount,
      pushFailed,
    };
  }

  resetAfterLocalClear(): void {
    this.hydratedGoalsFor = null;
    this.pendingResync = false;
    this.followUpSyncChain = 0;
    clearLastServerSyncAt();
    clearSyncProtocolV2();
    clearLastDataEpoch();
    this.setState({
      lastSyncAt: null,
      lastError: null,
      localDataVersion: this.state.localDataVersion + 1,
    });
  }

  startAutoSync(
    intervalMs = DEFAULT_PERIODIC_SYNC_MS,
    userId?: string | null
  ): void {
    this.stopAutoSync();

    this.isAutoSyncEnabled = true;
    this.periodicIntervalMs = intervalMs;
    registerSyncScheduler(() => this.scheduleDebouncedSync());

    void this.sync();

    this.resetPeriodicInterval();

    this.realtimeUnsubscribe = subscribeToRemoteSyncOperations({
      userId: userId ?? getCachedUserId(),
      onRemoteChange: () => this.scheduleRemoteDebouncedSync(),
      onResubscribe: () => this.runThrottledSync(),
    });

    this.onlineHandler = () => this.runThrottledSync();
    window.addEventListener("online", this.onlineHandler);

    this.visibilityHandler = () => {
      if (document.visibilityState === "visible") this.runThrottledSync();
    };
    document.addEventListener("visibilitychange", this.visibilityHandler);

    this.pageShowHandler = () => this.runThrottledSync();
    window.addEventListener("pageshow", this.pageShowHandler);
  }

  stopAutoSync(): void {
    this.isAutoSyncEnabled = false;
    clearSyncScheduler();

    this.clearDebounceTimer();
    if (this.realtimeUnsubscribe) {
      this.realtimeUnsubscribe();
      this.realtimeUnsubscribe = null;
    }
    unsubscribeFromRemoteSyncOperations();

    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    if (this.onlineHandler) {
      window.removeEventListener("online", this.onlineHandler);
      this.onlineHandler = null;
    }
    if (this.visibilityHandler) {
      document.removeEventListener("visibilitychange", this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.pageShowHandler) {
      window.removeEventListener("pageshow", this.pageShowHandler);
      this.pageShowHandler = null;
    }
  }
}

export const syncEngine = new SyncEngine();
