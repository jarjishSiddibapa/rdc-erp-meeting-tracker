import { Ornaments, WinterScene } from '../components/ChristmasArt';
import { useState, useEffect, lazy, Suspense } from 'react';
import { Modal, Switch, Alert, Layout, Menu, Avatar, Dropdown, Typography, Space, Tag, theme, Tooltip, Grid } from 'antd';
import {
  SettingOutlined, DatabaseOutlined, TeamOutlined, LockOutlined, LogoutOutlined,
  UserOutlined, ProjectOutlined, CloudServerOutlined,
  FileExcelOutlined, DashboardOutlined, MenuFoldOutlined, MenuUnfoldOutlined,
  BarChartOutlined, FieldTimeOutlined,
} from '@ant-design/icons';
import { appearanceAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { LoadingNotice } from '../components/ui/LoadingNotice';
import { DrawnRule } from '../components/motion/basics';
import ClosedShowcase from '../components/motion/ClosedShowcase';
import DashboardHome from './DashboardHome';

// Keep route chunks small, then warm them while the browser is idle so the first click feels
// instant. XLSX remains a second-level dynamic import and is not downloaded until requested.
const PAGE_LOADERS = {
  SR: () => import('./SRPage'),
  Digitization: () => import('./SRPage'),
  reports: () => import('./Reports'),
  insights: () => import('./SRInsights'),
  'update-tasks': () => import('./UpdateTasks'),
  users: () => import('./UserManagement'),
  backup: () => import('./BackupSettings'),
  password: () => import('./ChangePassword'),
};
const SRPage = lazy(PAGE_LOADERS.SR);
const UserManagement = lazy(PAGE_LOADERS.users);
const ChangePassword = lazy(PAGE_LOADERS.password);
const UpdateTasks = lazy(PAGE_LOADERS['update-tasks']);
const BackupSettings = lazy(PAGE_LOADERS.backup);
const Reports = lazy(PAGE_LOADERS.reports);
const SRInsights = lazy(PAGE_LOADERS.insights);

function preloadPage(key) {
  // Prefetching is opportunistic. A temporary network failure must never create an
  // unhandled rejection or prevent React.lazy from trying again on the real click.
  PAGE_LOADERS[key]?.().catch(() => {});
}

const { Header, Sider, Content, Footer } = Layout;
const { Text } = Typography;
const BRAND = 'var(--brand)';

const ROLE_COLORS = { admin: 'red', editor: 'blue', viewer: 'green' };

const MENU_ITEMS = [
  { key: 'home',         icon: <DashboardOutlined />,   label: 'Dashboard' },
  { type: 'divider' },
  { key: 'SR',           icon: <DatabaseOutlined />,    label: 'Service Requests' },
  { type: 'divider' },
  { key: 'Digitization', icon: <ProjectOutlined />,     label: 'Digitization Projects' },
  { type: 'divider' },
  { key: 'reports',      icon: <BarChartOutlined />,    label: 'Reports',            adminOnly: true },
  { type: 'divider' },
  { key: 'insights',     icon: <FieldTimeOutlined />,   label: 'SR Insights', adminOnly: true },
  { key: 'update-tasks', icon: <FileExcelOutlined />,   label: 'Update Tasks',      adminOnly: true },
  { key: 'users',        icon: <TeamOutlined />,        label: 'User Management',   adminOnly: true },
  { key: 'backup',       icon: <CloudServerOutlined />, label: 'Backup Settings',   adminOnly: true },
  { key: 'password',     icon: <LockOutlined />,        label: 'Change Password' },
];

const TITLES = {
  home:         'Dashboard',
  SR:           'Service Requests',
  Digitization: 'Digitization Projects',
  reports:      'Reports',
  insights:     'SR Insights',
  'update-tasks': 'Update Tasks',
  users:        'User Management',
  backup:       'Backup Settings',
  password:     'Change Password',
};

const ALL_KEYS = [...MENU_ITEMS.filter(i => i.key).map(i => i.key), 'password'];

export default function Dashboard({ appearance }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  async function saveTheme(enabled) {
    setSaving(true);
    setSaveError(false);
    try {
      const { data } = await appearanceAPI.save(enabled);
      appearance.setChristmas(data.christmas);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }

  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'admin';

  // Which panel was open survives a page refresh (sessionStorage — same scope as the
  // auth token, so it clears on tab close along with the session rather than sticking
  // around forever) instead of always bouncing back to the Dashboard home screen.
  const [activeKey, setActiveKey] = useState(() => {
    const saved = sessionStorage.getItem('activeKey');
    const adminOnlyKeys = MENU_ITEMS.filter(i => i.adminOnly).map(i => i.key);
    if (saved && ALL_KEYS.includes(saved) && (isAdmin || !adminOnlyKeys.includes(saved))) return saved;
    return 'home';
  });
  // A phone starts with the menu closed, so it never flashes open over the page and slides away.
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 768);
  const [navTarget, setNavTarget] = useState({ category: null, pendingWith: '' });
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();

  // md breakpoint (>=768px) and up gets the pinned, pushable sidebar; below that the
  // sidebar becomes a full-height overlay so it never squeezes data tables into a sliver.
  const isMobile = screens.md === undefined ? window.innerWidth < 768 : !screens.md;

  useEffect(() => { setCollapsed(isMobile); }, [isMobile]);
  useEffect(() => { sessionStorage.setItem('activeKey', activeKey); }, [activeKey]);
  useEffect(() => {
    const connection = navigator.connection;
    if (connection?.saveData || connection?.effectiveType === '2g') return undefined;
    const allowedKeys = isAdmin
      ? Object.keys(PAGE_LOADERS)
      : ['SR', 'Digitization', 'reports', 'password'];
    const warmRoutes = () => allowedKeys.forEach(preloadPage);
    if ('requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(warmRoutes, { timeout: 1800 });
      return () => window.cancelIdleCallback(handle);
    }
    const handle = window.setTimeout(warmRoutes, 800);
    return () => window.clearTimeout(handle);
  }, [isAdmin]);

  function handleNavigateToSR(category, name) {
    // Filter strictly by the Pending With column (exact match), not a free-text search —
    // otherwise a name that also happens to match Created By pulls in unrelated SRs.
    setNavTarget({ category, pendingWith: name });
    setActiveKey(category);
  }

  const menuItems = MENU_ITEMS
    .filter(item => !item.adminOnly || isAdmin)
    .map(({ key, icon, label, type }) => ({
      key, icon, type,
      label: key ? <span onPointerEnter={() => preloadPage(key)}>{label}</span> : label,
    }));

  useEffect(() => {
    document.title = `${TITLES[activeKey] || 'Home'} · RDC Digitization Review`;
    return () => { document.title = 'RDC Digitization Review'; };
  }, [activeKey]);

  const userMenu = {
    items: [
      ...(isAdmin ? [{ key: 'settings', icon: <SettingOutlined />, label: 'User settings' }] : []),
      { key: 'password', icon: <LockOutlined />, label: 'Change Password' },
      { type: 'divider' },
      { key: 'logout', icon: <LogoutOutlined />, label: 'Logout', danger: true },
    ],
    onClick: ({ key }) => {
      if (key === 'settings') setSettingsOpen(true);
      else if (key === 'logout') logout();
      else setActiveKey(key);
    },
  };

  function selectMenu({ key }) {
    setActiveKey(key);
    if (isMobile) setCollapsed(true);
  }

  function renderContent() {
    switch (activeKey) {
      case 'home':         return <DashboardHome onNavigateToSR={handleNavigateToSR} />;
      case 'SR':           return <SRPage key="SR" category="SR" excludeClosed initialPendingWith={navTarget.category === 'SR' ? navTarget.pendingWith : ''} />;
      case 'Digitization': return <SRPage key="Digitization" category="Digitization" excludeClosed initialPendingWith={navTarget.category === 'Digitization' ? navTarget.pendingWith : ''} />;
      case 'reports':      return <Reports />;
      case 'insights':     return <SRInsights />;
      case 'update-tasks': return <UpdateTasks />;
      case 'users':        return <UserManagement />;
      case 'backup':       return <BackupSettings />;
      case 'password':     return <ChangePassword />;
      default:             return <DashboardHome onNavigateToSR={handleNavigateToSR} />;
    }
  }

  return (
    <Layout style={{ minHeight: '100dvh' }}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      {isMobile && !collapsed && (
        <div
          onClick={() => setCollapsed(true)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 999 }}
        />
      )}

      {/* On mobile, positioning/transform live on this wrapper div rather than the Sider
          itself — antd applies its own !important-heavy inline styles directly to
          .ant-layout-sider for its collapse animation, which silently overrides a
          transform set on that same element. */}
      <div className="navigation-rail" style={isMobile ? {
        position: 'fixed', insetInlineStart: 0, top: 0, bottom: 0, zIndex: 1000, height: '100dvh',
        transform: collapsed ? 'translateX(-100%)' : 'translateX(0)',
        transition: 'transform 0.25s ease',
      } : undefined}>
      <Sider
        collapsible collapsed={isMobile ? false : collapsed} onCollapse={setCollapsed} trigger={null}
        style={{
          background: token.colorBgContainer, borderRight: `1px solid ${token.colorBorderSecondary}`,
          height: isMobile || appearance.christmas ? '100%' : undefined,
        }}
        width={220}
      >
        {/* Logo area */}
        <div style={{
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          padding: collapsed && !isMobile ? '10px 6px' : '10px 14px',
          minHeight: 60, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          {collapsed && !isMobile ? (
            /* Collapsed: show just the green RDC badge */
            <div style={{
              width: 36, height: 36, borderRadius: 8, background: BRAND,
              color: '#fff', fontSize: 12, fontWeight: 800,
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>RDC</div>
          ) : (
            /* Expanded: show full logo */
            <>
              <img
                src="/rdc-logo.png"
                alt="RDC"
                style={{ width: '100%', maxHeight: 52, objectFit: 'contain', display: 'block' }}
                onError={e => {
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
                }}
              />
              {/* Fallback */}
              <div style={{
                display: 'none', alignItems: 'center', gap: 8, width: '100%'
              }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 8, background: BRAND,
                  color: '#fff', fontSize: 13, fontWeight: 800, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>RDC</div>
                <div>
                  <Text strong style={{ fontSize: 12, display: 'block', lineHeight: 1.2 }}>RDC Digitization Review</Text>
                  <Text type="secondary" style={{ fontSize: 11 }}>We Promise We Deliver</Text>
                </div>
              </div>
            </>
          )}
        </div>

        <nav aria-label="Main">
          <Menu
            mode="inline" selectedKeys={[activeKey]}
            onClick={selectMenu}
            items={menuItems}
            style={{ border: 'none', marginTop: 4 }}
          />
        </nav>
        <WinterScene key={activeKey} />
      </Sider>
      </div>

      <Layout style={{ minWidth: 0 }}>
        <Header style={{
          background: token.colorBgContainer,
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          padding: '0 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          position: 'sticky', top: 0, zIndex: 10,
        }}>
          <Space size={{ xs: 8, sm: 16 }}>
            <Tooltip title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
              <button
                type="button"
                className="sidebar-toggle"
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-expanded={!collapsed}
                onClick={() => setCollapsed(c => !c)}
                style={{
                  border: 'none', padding: 0,
                  width: 36, height: 36, borderRadius: 8, display: 'flex',
                  alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                  color: token.colorText, background: token.colorFillTertiary, flexShrink: 0,
                }}
              >
                {collapsed ? <MenuUnfoldOutlined style={{ fontSize: 16 }} /> : <MenuFoldOutlined style={{ fontSize: 16 }} />}
              </button>
            </Tooltip>
            <span key={activeKey} style={{ display: 'inline-block', lineHeight: 1.2 }}>
              <h1 className="header-title">{TITLES[activeKey] || ''}</h1>
              <DrawnRule />
            </span>
          </Space>

          <Ornaments key={`art-${activeKey}`} />
          <Space size={{ xs: 10, sm: 20 }}>
            <Dropdown menu={userMenu} trigger={['hover', 'click']} placement="bottomRight">
              <button type="button" aria-label="Account menu" className="account-menu">
                <Space>
                  <Avatar size="small" icon={<UserOutlined />} style={{ background: token.colorPrimary }} />
                  <Text className="hide-on-mobile">{user?.full_name}</Text>
                  <Tag color={ROLE_COLORS[user?.role]}>{user?.role?.toUpperCase()}</Tag>
                </Space>
              </button>
            </Dropdown>
          </Space>
        </Header>

        <Content id="main-content" tabIndex={-1}
          style={{
            position: 'relative', padding: isMobile ? 12 : 20, background: token.colorBgLayout,
            overflowY: 'auto', overflowX: 'hidden', width: '100%',
          }}
        >
          <div key={activeKey} className="page-enter" style={{ position: 'relative', minWidth: 0 }}>
            <Suspense fallback={<LoadingNotice />}>
              {renderContent()}
            </Suspense>
          </div>
        </Content>
        <Footer style={{
          textAlign: 'center', padding: '8px 16px', fontSize: 11,
          color: token.colorTextTertiary, background: token.colorBgContainer,
          borderTop: `1px solid ${token.colorBorderSecondary}`,
        }}>
          updated & maintained by Jarjish :)
        </Footer>
      </Layout>
      {isAdmin && (
        <Modal title="User settings" open={settingsOpen} footer={null} width={440}
          onCancel={() => setSettingsOpen(false)}>
          <div className="appearance-setting">
            <div>
              <Text strong id="christmas-label">Christmas theme</Text>
              <div><Text type="secondary">Applies to everyone, including the sign-in page. Other open tabs update on refresh.</Text></div>
            </div>
            <Switch aria-labelledby="christmas-label" checked={appearance.christmas === true}
              disabled={appearance.christmas === null} loading={saving} onChange={saveTheme} />
          </div>
          {appearance.christmas === null && <Alert type="warning" title="Reload the page to retrieve the current setting." />}
          {saveError && <Alert type="error" title="Could not save the theme. Please try again." />}
        </Modal>
      )}
      <ClosedShowcase />
    </Layout>
  );
}
