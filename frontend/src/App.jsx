import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import AuthProvider from './context/AuthProvider';
import { useAuth } from './context/auth-context';
import I18nProvider from './i18n/I18nProvider';
import Navbar from './components/Navbar';
import FavoritesSync from './components/FavoritesSync';
import ScrollToTop from './components/ScrollToTop';
import Toast from './components/Toast';
import ChatButton from './components/ChatButton';
import Snowfall from './components/Snowfall';
import { startSnowCaps } from './lib/snowCaps';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import ShopPage from './pages/ShopPage';
import CorporatePage from './pages/CorporatePage';
import AboutPage from './pages/AboutPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AccountPage from './pages/AccountPage';
import { ConfirmPasswordPage, ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from './pages/AuthLinkPages';
import PageMeta from './components/PageMeta';
import PrintPage from './pages/PrintPage';
import { PRINT_PAGES } from './lib/printPages';
import api from './lib/api';
import { registerCategories, registerColors } from './lib/catalog';
import en from './i18n/en';
import ru from './i18n/ru';

// Heavy or rarely used pages load on demand, so the storefront doesn't
// download the 3D/editor libraries (three.js, Konva) or the admin panel.
const loadDesignPage = () => import('./pages/DesignPage');
const DesignPage = lazy(loadDesignPage);
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const PaymentResultPage = lazy(() => import('./pages/PaymentResultPage'));
const AdminLayout = lazy(() => import('./components/AdminLayout'));
const AdminDashboard = lazy(() => import('./pages/admin/DashboardPage'));
const AdminOrders = lazy(() => import('./pages/admin/OrdersPage'));
const AdminProducts = lazy(() => import('./pages/admin/ProductsPage'));
const AdminUsers = lazy(() => import('./pages/admin/UsersPage'));
const AdminRoles = lazy(() => import('./pages/admin/RolesPage'));
const AdminQuotes = lazy(() => import('./pages/admin/QuotesPage'));
const AdminLogs = lazy(() => import('./pages/admin/LogsPage'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'));
const AdminConstructor = lazy(() => import('./pages/admin/ConstructorPage'));
const AdminHeroSpecial = lazy(() => import('./pages/admin/HeroSpecialPage'));
const AdminHomeTiles = lazy(() => import('./pages/admin/HomeTilesPage'));
const AdminCategories = lazy(() => import('./pages/admin/CategoriesPage'));

// Fetch the constructor code once the current page is idle, so opening it
// later is instant without slowing down the first page load.
function usePrefetchDesignPage() {
  useEffect(() => {
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 2500));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const handle = idle(() => { loadDesignPage().catch(() => {}); });
    return () => cancel(handle);
  }, []);
}

// Colours and categories set in admin live in the settings; load them once
// so every page (swatches, shop, constructor, admin) knows them.
function useCustomColors() {
  const [season, setSeason] = useState('normal');
  useEffect(() => {
    api.get('/api/settings')
      .then((r) => {
        registerColors(r.data?.customColors);
        registerCategories(r.data?.categories, { en, ru });
        setSeason(r.data?.seasonMode || 'normal');
      })
      .catch(() => {});
  }, []);
  // Snow on the buttons (index.css .snowcap) follows the same switch.
  useEffect(() => { document.documentElement.dataset.season = season; }, [season]);
  return season;
}

function PageLoading() {
  return <div style={{ minHeight: '60vh' }} aria-busy="true" />;
}

function AppContent() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  // Only signed-in admins get the panel; everyone else sees the normal site.
  const isAdmin = pathname.startsWith('/admin') && user?.role === 'admin';
  usePrefetchDesignPage();
  const season = useCustomColors();
  // New Year mode: snow on every button (not in the admin panel).
  const capButtons = season === 'newyear' && !pathname.startsWith('/admin');
  useEffect(() => (capButtons ? startSnowCaps() : undefined), [capButtons]);

  return (
    <>
      <PageMeta />
      {!isAdmin && <Navbar />}
      <Toast />
      <ChatButton />
      {season === 'newyear' && !pathname.startsWith('/admin') && !pathname.startsWith('/design') && <Snowfall />}
      <FavoritesSync />
      <ScrollToTop />
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/shop" element={<ShopPage />} />
        <Route path="/corporate" element={<CorporatePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/terms" element={<LegalPage doc="terms" />} />
        <Route path="/privacy" element={<LegalPage doc="privacy" />} />
        {PRINT_PAGES.map((p) => <Route key={p.path} path={p.path} element={<PrintPage page={p} />} />)}
        <Route path="/product/:id" element={<ProductDetailPage />} />
        {/* Design editor — existing Fabric.js page, do not replace */}
        <Route path="/design/:productId" element={<DesignPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/checkout/paid" element={<PaymentResultPage />} />

        {/* Customer auth */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/confirm-password" element={<ConfirmPasswordPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/account" element={<AccountPage />} />
        </Route>

        {/* Public admin login */}

        {/* Protected admin panel */}
        <Route element={<ProtectedRoute roles={['admin']} fallback={<NotFoundPage />} />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="constructor" element={<AdminConstructor />} />
            <Route path="hero-special" element={<AdminHeroSpecial />} />
            <Route path="home-tiles" element={<AdminHomeTiles />} />
            <Route path="categories" element={<AdminCategories />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="roles" element={<AdminRoles />} />
            <Route path="quotes" element={<AdminQuotes />} />
            <Route path="logs" element={<AdminLogs />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </Suspense>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <I18nProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </I18nProvider>
    </BrowserRouter>
  );
}
