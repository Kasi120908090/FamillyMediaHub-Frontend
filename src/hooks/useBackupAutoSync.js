import { useEffect, useMemo, useRef } from "react";
import { AppState, Platform } from "react-native";
import { backupAutoSyncService } from "../services/backupAutoSyncService";
import { backupBackgroundTask } from "../services/backupBackgroundTask";
import { logError, logEvent } from "../utils/logger";
import {
  ensureRegisteredDevice,
  getLoggedInChildId,
  getRegisteredDeviceId,
} from "../utils/deviceRegistration";

const SYNC_INTERVAL_MINUTES = 15;
export function useBackupAutoSync({ authToken, currentUser, parentDevices, refreshDevices, loadDeviceChildren }) {
  const intervalRef = useRef(null);
  const deviceRegistrationRef = useRef(false);
  const latestContextRef = useRef(null);
  const deviceId = useMemo(
    () => getRegisteredDeviceId(currentUser, parentDevices),
    [currentUser, parentDevices]
  );
  const childId = useMemo(() => getLoggedInChildId(currentUser), [currentUser]);

  // Effect to start and stop the auto-sync process based on auth state and settings.
  useEffect(() => {
    let isMounted = true;

    const stopTimer = () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    const stopAutoSync = async () => {
      logEvent("[useBackupAutoSync] Stopping auto-sync timer and background task.");
      stopTimer();
      latestContextRef.current = null;
      await backupAutoSyncService.stopNow().catch(() => {});
      await backupBackgroundTask.saveContext(null).catch(() => {});
      await backupBackgroundTask.unregister().catch(() => {});
    };

    const run = async () => {
      if (!latestContextRef.current) {
        return;
      }
      const enabled = await backupAutoSyncService.isEnabled().catch(() => false);

      if (!enabled) {
        logEvent("[NATIVE_CRASH_CANDIDATE]", {
          phase: "backup_autosync_disabled",
        });
        await stopAutoSync();
        return;
      }
      logEvent("[useBackupAutoSync] Running periodic sync check.");
      await backupAutoSyncService.runOnce(latestContextRef.current).catch((error) => {
        logError("[NATIVE_CRASH_CANDIDATE]", error, {
          phase: "backup_autosync_run_once",
          platform: Platform.OS,
          context: latestContextRef.current ? 'present' : 'missing',
        });
      });
    };

    const ensureDeviceId = async () => {
      if (deviceRegistrationRef.current) return getRegisteredDeviceId(currentUser, parentDevices);
      deviceRegistrationRef.current = true;
      try {
        return await ensureRegisteredDevice({
          authToken,
          currentUser,
          parentDevices,
          refreshDevices,
          childId,
          loadDeviceChildren,
        });
      } catch {
        return null;
      } finally {
        deviceRegistrationRef.current = false;
      }
    };

    const start = async () => {
      stopTimer();

      if (!authToken || !currentUser) {
        latestContextRef.current = null;
        await backupBackgroundTask.saveContext(null);
        await backupBackgroundTask.unregister().catch(() => {});
        return;
      }

      const settings = await backupAutoSyncService.getSettings();
      logEvent("[USE_EFFECT_TRIGGERED]", {
        hook: "useBackupAutoSync",
        hasToken: Boolean(authToken),
        userId: currentUser?.id,
        enabled: settings.enabled,
        platform: Platform.OS,
      });

      if (!isMounted || !settings.enabled) {
        await stopAutoSync();
        return;
      }

      // Ensure device is registered before proceeding.
      const resolvedDeviceId = await ensureDeviceId();

      if (!resolvedDeviceId) {
        latestContextRef.current = null;
        await backupBackgroundTask.saveContext(null);
        await backupBackgroundTask.unregister().catch(() => {});
        return;
      }

      const stillEnabled = await backupAutoSyncService.isEnabled().catch(() => false);

      if (!isMounted || !stillEnabled) {
        await stopAutoSync();
        return;
      }

      latestContextRef.current = {
        token: authToken,
        deviceId: resolvedDeviceId,
        childId,
        settings,
      };

      await backupBackgroundTask.saveContext(latestContextRef.current);
      await backupBackgroundTask.register({
        intervalMinutes: SYNC_INTERVAL_MINUTES,
      }).catch((error) => {
        logError("[NATIVE_CRASH_CANDIDATE]", error, {
          phase: "background_task_register",
          platform: Platform.OS,
        });
      });

      // Run once immediately on start.
      await run();

      intervalRef.current = setInterval(
        run,
        SYNC_INTERVAL_MINUTES * 60 * 1000
      );
    };

    const subscription = AppState.addEventListener("change", async (state) => {
      if (state !== "active") {
        return;
      }

      const enabled = await backupAutoSyncService.isEnabled().catch(() => false);

      if (!enabled) {
        await stopAutoSync();
        return;
      }

      start(); // Re-initialize and run sync on app activation.
    });

    start();

    return () => {
      isMounted = false;
      stopTimer();
      subscription.remove();
    };
  }, [authToken, childId, currentUser, deviceId, loadDeviceChildren, parentDevices, refreshDevices]);
}
