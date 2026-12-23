import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { appearanceAPI } from './services/api';
import './christmas.css';
import { ConfigProvider } from 'antd';
import { AuthProvider, useAuth } from './context/AuthContext';
import GlobalLoadingIndicator, { LoadingNotice } from './components/ui/LoadingNotice';

// App.jsx is the root — anything imported here eagerly ends up in every route's initial
// bundle, /login included. Login and Dashboard each pull in their own antd surface, so
// route-level lazy() here keeps an authenticated user from paying for Login's weight and vice versa — the same
// pattern Dashboard.jsx already uses one level down for its own sub-pages.
const Login = lazy(() => import('./pages/Login'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Dashboard = lazy(() => import('./pages/Dashboard'));

// The logo green (#00B51A) is too light to carry text, so buttons, links and menu text use a deeper
// shade of it (5.3:1 against white). The bright one stays for charts and decoration.
const BRAND_TEXT = '#047d16';

function PageFallback() {
  return <LoadingNotice fullPage />;
}

function ProtectedRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

function PublicRoute({ children }) {
  const { user } = useAuth();
  return user ? <Navigate to="/" replace /> : children;
}

function AppRoutes({ appearance }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
        <Route path="/forgot-password" element={<PublicRoute><ForgotPassword /></PublicRoute>} />
        <Route path="/reset-password" element={<PublicRoute><ResetPassword /></PublicRoute>} />
        <Route path="/*" element={<ProtectedRoute><Dashboard appearance={appearance} /></ProtectedRoute>} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  const [christmas, setChristmas] = useState(null);
  useEffect(() => {
    appearanceAPI.read().then(({ data }) => setChristmas(data.christmas)).catch(() => {
      // A settings outage must never prevent sign-in.
      setChristmas(null);
    });
  }, []);
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-christmas', christmas === true);
  }, [christmas]);

  const primary = christmas ? '#126049' : BRAND_TEXT;
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: primary,
          colorInfo: primary,
          // Ant Design's default secondary, placeholder and link colours fall below 4.5:1.
          colorTextSecondary: 'rgba(0,0,0,0.68)',
          colorTextDescription: 'rgba(0,0,0,0.62)',
          colorTextTertiary: 'rgba(0,0,0,0.6)',
          colorTextPlaceholder: 'rgba(0,0,0,0.56)',
          colorError: '#cf1322',
          colorLink: BRAND_TEXT,
          colorLinkHover: '#035c10',
          // Set the tints too: derived from a deep green they come out grey.
          colorPrimaryBg: '#e6f7e8',
          colorPrimaryBgHover: '#d3f0d6',
          ...(christmas && {
            colorBgLayout: '#f7f6ef',
            colorPrimaryBg: '#e2f1e9',
            colorPrimaryBgHover: '#cbe6da',
            colorBorderSecondary: '#e6e4d8',
            colorLink: primary,
            colorLinkHover: '#287962',
          }),
          borderRadius: 10,
          fontFamily: 'Aptos, "Segoe UI Variable", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif',
          controlHeight: 36,
          controlHeightLG: 42,
          motionDurationFast: '0.1s',
          motionDurationMid: '0.15s',
          motionDurationSlow: '0.2s',
        },
        components: {
          Table: {
            fontSize: 13,
            ...(christmas && { headerBg: '#edf4ef', headerColor: '#214c40', rowHoverBg: '#fffaee' }),
          },
          Menu: { itemHeight: 40, ...(christmas && { itemSelectedBg: '#e2f1e9', itemSelectedColor: '#104c40' }) },
          ...(christmas && {
            Select: { optionSelectedBg: '#e2f1e9' },
            Pagination: { itemActiveBg: '#e2f1e9' },
          }),
        }
      }}
    >
      <GlobalLoadingIndicator />
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes appearance={{ christmas, setChristmas }} />
        </BrowserRouter>
      </AuthProvider>
    </ConfigProvider>
  );
}
