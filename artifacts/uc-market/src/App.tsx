import { useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter, Link } from 'wouter';
import { CircleUserRound, Gamepad2, ShieldCheck } from 'lucide-react';
import {
  getGetUcAdminSummaryQueryKey,
  setAuthTokenGetter,
  useGetUcAdminSummary,
} from '@workspace/api-client-react';
import HomePage from '@/pages/home';
import ProfilePage from '@/pages/profile';
import AdminPage from '@/pages/admin';
import { SplashScreen } from '@/components/splash-screen';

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
        <span className="eyebrow">SIMBA UC · PUBG MOBILE</span>
        <h1 id="launch-title">Откройте магазин в Telegram</h1>
        <p>
          В окне предпросмотра Replit показывается эта инструкция. Откройте чат с ботом, отправьте
          /start и нажмите кнопку «Каталог UC». Профиль и покупки доступны при запуске
          Mini App из Telegram.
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

function StoreShell({ previewMode }: { previewMode: boolean }) {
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

  if (!initData && !previewMode) return <LaunchRequirement />;
  const adminConfirmed = Boolean(adminAccess.data) && !adminAccess.isError;

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link href="/" className="brand" data-testid="link-home">
          <span className="brand-mark"><img src={`${import.meta.env.BASE_URL}images/simba-logo.webp`} alt="" /></span>
          <span>
            <span className="brand-title">SIMBA UC</span>
          <span className="brand-caption">PUBG Mobile</span>
          </span>
        </Link>
        <nav className="nav-links" aria-label="Основная навигация">
          <NavLink href="/" active={location === '/'} testId="link-catalog">
            <Gamepad2 size={16} aria-hidden="true" /> Каталог
          </NavLink>
          <NavLink href="/profile" active={location === '/profile'} testId="link-profile">
            <CircleUserRound size={16} aria-hidden="true" /> Профиль
          </NavLink>
          {(adminConfirmed || previewMode) && (
            <NavLink href="/admin" active={location === '/admin'} testId="link-admin">
              <ShieldCheck size={16} aria-hidden="true" /> Админ
            </NavLink>
          )}
        </nav>
      </header>
      {previewMode && (
        <div className="preview-banner" role="status" data-testid="status-preview-mode">
          Предпросмотр · заказы не сохраняются
        </div>
      )}
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/">
            <HomePage previewMode={previewMode} />
          </Route>
          <Route path="/profile">
            <ProfilePage previewMode={previewMode} />
          </Route>
          <Route path="/admin">
            <AdminPage confirmed={adminConfirmed} loading={adminAccess.isLoading} previewMode={previewMode} />
          </Route>
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </div>
  );
}

function App() {
  const [hasInitData, setHasInitData] = useState(() => Boolean(readTelegramInitData()));
  const [splashState, setSplashState] = useState<'loading' | 'leaving' | 'hidden'>('loading');

  useEffect(() => {
    const syncTelegram = () => setHasInitData(Boolean(readTelegramInitData()));
    syncTelegram();
    const timer = window.setTimeout(syncTelegram, 500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setSplashState('leaving'), 2700);
    const hideTimer = window.setTimeout(() => setSplashState('hidden'), 3000);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          {hasInitData ? <StoreShell previewMode={false} /> : import.meta.env.DEV ? <StoreShell previewMode /> : <LaunchRequirement />}
          {splashState !== 'hidden' && <SplashScreen leaving={splashState === 'leaving'} />}
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
