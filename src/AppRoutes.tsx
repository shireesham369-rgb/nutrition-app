import { Link, Route, Routes, useLocation } from 'react-router';

// Milestone 0 placeholder. Screens, tokens and tabs arrive in later milestones.
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Placeholder />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

function Placeholder() {
  return (
    <main>
      <h1>Nutrition app</h1>
      <p>Project skeleton. Screens arrive in later milestones.</p>
    </main>
  );
}

function NotFound() {
  const { pathname } = useLocation();
  return (
    <main>
      <h1>Page not found</h1>
      <p data-testid="not-found-path">{pathname}</p>
      <Link to="/">Go to home</Link>
    </main>
  );
}
