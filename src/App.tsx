// The app root: opens on-device storage for this build (production or one preview), then provides
// the shared data, toasts and food data to the screens.
import { useCallback } from 'react';
import { Button } from './components/index.ts';
import { AppDataProvider, useOpenDatabase } from './app/AppData.tsx';
import { databaseNameFor } from './app/dbName.ts';
import { FoodDataProvider, loadFoodData } from './app/FoodData.tsx';
import { MessageScreen } from './app/Layout.tsx';
import { browserOfflineDeps, OfflineProvider } from './app/OfflineStatus.tsx';
import { ToastProvider } from './app/Toasts.tsx';
import { AppRoutes } from './AppRoutes.tsx';
import { UpgradeScreen } from './screens/Upgrade/UpgradeScreen.tsx';
import shared from './screens/screens.module.css';

const now = () => new Date();
const BASE = import.meta.env.BASE_URL;
const offlineDeps = browserOfflineDeps(BASE);

function Reload({ label = 'Reload' }: { label?: string }) {
  return <Button styleVariant="primary" label={label} onClick={() => window.location.reload()} />;
}

export function App() {
  const state = useOpenDatabase(databaseNameFor(BASE), now);
  const load = useCallback(() => loadFoodData(BASE), []);
  if (state.status === 'opening') return null;
  if (state.status === 'backup-first') return <UpgradeScreen upgrade={state.upgrade} />;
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
          ? 'Your data could not be upgraded to this version. It was kept exactly as it was. Reload to try again.'
          : `${message} The app keeps your data only on this device, so it needs on-device storage. Private browsing can turn it off.`;
    return (
      <MessageScreen title={code === 'UpgradeFailed' ? 'Your data was not updated' : 'Storage is not available'}>
        <p className={shared.cardMeta}>{text}</p>
        <Reload />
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
