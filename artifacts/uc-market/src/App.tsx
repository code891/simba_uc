import { useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter, Link } from 'wouter';
import { CircleUserRound, Gamepad2, ShieldCheck, Sparkles } from 'lucide-react';
import {
  getGetUcAdminSummaryQueryKey,
  setAuthTokenGetter,
  useGetUcAdminSummary,
} from '@workspace/api-client-react';
import HomePage from '@/pages/home';
import ProfilePage from '@/pages/profile';
import AdminPage from '@/pages/admin';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 20_000, refetchOnWindowFocus: true, retry: 1 },
  },
});

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData?: string;
        ready?: () => void;
        expand?: () => void;
      };
    };
  }
}

const readTelegramInitData = () => window.Telegram?.WebApp?.initData?.trim() ?? '';
setAuthTokenGetter(() => readTelegramInitData() || null);

function LaunchRequirement() {
  return (
    <main className="app-shell">
      <section className="requirement" aria-labelledby="launch-title">
        <div className="requirement-icon"><Gamepad2 size={22} aria-hidden="true" /></div>
        <span className="eyebrow">A small shop, right inside Telegram</span>
        <h1 id="launch-title">Open this shop in Telegram</h1>
        <p>
          Your account and order history are securely provided by Telegram. Open this Mini App
          from its Telegram chat to continue. This browser preview does not contain Telegram
          launch data, so no account or purchases can be shown here.
        </p>
      </section>
    </main>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function NavLink({
  href,
  active,
  children,
  testId,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
  testId: string;
}) {
  return (
    <Link href={href} className={`nav-link${active ? ' active' : ''}`} data-testid={testId}>
      {children}
    </Link>
  );
}

function StoreShell() {
  const [location] = useLocation();
  const initData = readTelegramInitData();
  const adminAccess = useGetUcAdminSummary({
    query: {
      enabled: Boolean(initData),
      queryKey: getGetUcAdminSummaryQueryKey(),
      retry: false,
      refetchOnMount: 'always',
    },
  });

  useEffect(() => {
    if (initData) {
      window.Telegram?.WebApp?.ready?.();
      window.Telegram?.WebApp?.expand?.();
    }
  }, [initData]);

  if (!initData) return <LaunchRequirement />;
  const adminConfirmed = Boolean(adminAccess.data) && !adminAccess.isError;

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link href="/" className="brand" data-testid="link-home">
          <span className="brand-mark"><Sparkles size={19} aria-hidden="true" /></span>
          <span>
            <span className="brand-title">Peach Drop</span>
            <span className="brand-caption">UC, without the fuss</span>
          </span>
        </Link>
        <nav className="nav-links" aria-label="Main navigation">
          <NavLink href="/" active={location === '/'} testId="link-catalog">
            <Gamepad2 size={16} aria-hidden="true" /> Shop
          </NavLink>
          <NavLink href="/profile" active={location === '/profile'} testId="link-profile">
            <CircleUserRound size={16} aria-hidden="true" /> Profile
          </NavLink>
          {adminConfirmed && (
            <NavLink href="/admin" active={location === '/admin'} testId="link-admin">
              <ShieldCheck size={16} aria-hidden="true" /> Admin
            </NavLink>
          )}
        </nav>
      </header>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={HomePage} />
          <Route path="/profile" component={ProfilePage} />
          <Route path="/admin">
            <AdminPage confirmed={adminConfirmed} loading={adminAccess.isLoading} />
          </Route>
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </div>
  );
}

function App() {
  const [hasInitData, setHasInitData] = useState(() => Boolean(readTelegramInitData()));

  useEffect(() => {
    const syncTelegram = () => setHasInitData(Boolean(readTelegramInitData()));
    syncTelegram();
    const timer = window.setTimeout(syncTelegram, 500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          {hasInitData ? <StoreShell /> : <LaunchRequirement />}
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
