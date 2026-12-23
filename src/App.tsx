// The app root: opens on-device storage for this build (production or one preview), then provides
// the shared data, toasts and food data to the screens.
import { useCallback, useEffect, useState } from 'react';
import { Button } from './components/index.ts';
import { AppDataProvider, useOpenDatabase } from './app/AppData.tsx';
import { databaseNameFor } from './app/dbName.ts';
import { FoodDataProvider, loadFoodData } from './app/FoodData.tsx';
import { MessageScreen } from './app/Layout.tsx';
import { browserOfflineDeps, OfflineProvider } from './app/OfflineStatus.tsx';
import { ToastProvider } from './app/Toasts.tsx';
import { AppRoutes } from './AppRoutes.tsx';
import { DamagedDataScreen, UpgradeScreen } from './screens/Upgrade/UpgradeScreen.tsx';
import shared from './screens/screens.module.css';

const now = () => new Date();
const BASE = import.meta.env.BASE_URL;
const offlineDeps = browserOfflineDeps(BASE);

function Reload({ label = 'Reload' }: { label?: string }) {
  return <Button styleVariant="primary" label={label} onClick={() => window.location.reload()} />;
}

/** Opening is normally instant, so nothing shows. Checking years of V1 data can take a few seconds. */
function Opening() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 1000);
    return () => clearTimeout(timer);
  }, []);
  if (!slow) return null;
  return (
    <MessageScreen title="Opening your data">
      <p className={shared.cardMeta}>This can take a little longer when you have logged a lot.</p>
    </MessageScreen>
  );
}

export function App() {
  const state = useOpenDatabase(databaseNameFor(BASE), now);
  const load = useCallback(() => loadFoodData(BASE), []);
  if (state.status === 'opening') return <Opening />;
  if (state.status === 'backup-first') return <UpgradeScreen upgrade={state.upgrade} />;
  if (state.status === 'damaged') return <DamagedDataScreen check={state.check} />;
  if (state.status === 'reload') {
    return (
      <MessageScreen title="A newer version is open">
        <p className={shared.cardMeta}>The app was updated in another tab. Reload to keep using it with your data.</p>
        <Reload />
      </MessageScreen>
    );
  }
  if (state.status === 'failed') {
    const { code, message } = state.error;
    const text =
      code === 'VersionTooNew'
        ? 'Your data was saved by a newer version of the app. Reload to get the latest version. Nothing was changed.'
        : code === 'UpgradeFailed'
          ? 'The update stopped before it finished, so nothing was changed. Your data was kept exactly as it was. If this device is almost full, free up some space first, then try again.'
          : `${message} The app keeps your data only on this device, so it needs on-device storage. Private browsing can turn it off.`;
    return (
      <MessageScreen title={code === 'UpgradeFailed' ? 'Your data was not updated' : code === 'VersionTooNew' ? 'Get the latest version' : 'Storage is not available'}>
        <p className={shared.cardMeta}>{text}</p>
        <Reload label={code === 'UpgradeFailed' ? 'Try again' : undefined} />
      </MessageScreen>
    );
  }
  return (
    <AppDataProvider db={state.db} now={now} fallback={null}>
      <ToastProvider>
        <OfflineProvider deps={offlineDeps}>
          <FoodDataProvider load={load}>
            <AppRoutes />
          </FoodDataProvider>
        </OfflineProvider>
      </ToastProvider>
    </AppDataProvider>
  );
}
