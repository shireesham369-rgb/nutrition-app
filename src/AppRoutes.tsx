import { Link, Navigate, Route, Routes, useLocation } from 'react-router';
import { useAppData } from './app/AppData.tsx';
import { MessageScreen } from './app/Layout.tsx';
import { FoodDetails } from './screens/FoodDetails/FoodDetails.tsx';
import { FoodSearch } from './screens/FoodSearch/FoodSearch.tsx';
import { CustomFoodForm } from './screens/MyMenu/CustomFoodForm.tsx';
import { MealEditor } from './screens/MyMenu/MealEditor.tsx';
import { Archived, MyMenu } from './screens/MyMenu/MyMenu.tsx';
import { RecipeBuilder } from './screens/MyMenu/RecipeBuilder.tsx';
import { Progress } from './screens/Progress/Progress.tsx';
import { Profile } from './screens/Profile/Profile.tsx';
import { Home } from './screens/Home/Home.tsx';
import { Log } from './screens/Log/Log.tsx';
import { Onboarding } from './screens/Onboarding/Onboarding.tsx';
import { NutritionDetails } from './screens/NutritionDetails/NutritionDetails.tsx';
import shared from './screens/screens.module.css';

// The four tabs (Home, My Menu, Log, Progress) and the screens they open. Until onboarding is done
// (or skipped) every route goes to it.
export function AppRoutes() {
  const { settings } = useAppData();
  const { pathname } = useLocation();
  if (!settings.onboardingComplete && pathname !== '/welcome') return <Navigate to="/welcome" replace />;
  return (
    <Routes>
      <Route path="/welcome" element={<Onboarding />} />
      <Route path="/" element={<Home />} />
      <Route path="/nutrition" element={<NutritionDetails />} />
      <Route path="/log" element={<Log />} />
      <Route path="/log-food" element={<FoodSearch />} />
      <Route path="/log-food/food/:id" element={<FoodDetails />} />
      <Route path="/menu" element={<MyMenu />} />
      <Route path="/menu/archived" element={<Archived />} />
      <Route path="/menu/meals/new" element={<MealEditor />} />
      <Route path="/menu/meals/:id" element={<MealEditor />} />
      <Route path="/menu/recipes/new" element={<RecipeBuilder />} />
      <Route path="/menu/recipes/:id" element={<RecipeBuilder />} />
      <Route path="/menu/custom/new" element={<CustomFoodForm />} />
      <Route path="/menu/custom/:id" element={<CustomFoodForm />} />
      <Route path="/progress" element={<Progress />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export function NotFound() {
  const { pathname } = useLocation();
  return (
    <MessageScreen title="Page not found">
      <p className={shared.cardMeta} data-testid="not-found-path">
        {pathname}
      </p>
      <Link to="/">Go to home</Link>
    </MessageScreen>
  );
}
