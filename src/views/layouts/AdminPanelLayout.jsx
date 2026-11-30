import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
    LayoutTemplate,
    Images,
    MessageSquareQuote,
    MessageCircleQuestion,
    Package,
    BedDouble,
    PackagePlus,
    Shapes,
    ConciergeBell,
    ClipboardList,
    MapPinned,
    FileQuestion,
    Scale,
    TicketPercent,
    Users,
    Inbox,
    Settings,
    MessageSquareText,
    ExternalLink,
    LogOut,
    ChevronsUpDown,
    ChevronDown,
    Clock,
    CalendarRange,
    PanelLeft,
    CalendarCheck,
    PartyPopper,
    CalendarPlus,
    CreditCard,
    Film,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import useFetch from '../../hooks/useFetch';
import '../../assets/styles/villa.css';

// Menu dikelompokkan; setiap menu punya ikon yang unik dan sesuai fungsinya.
const menuItems = {
    admin: [
        {
            label: 'Konten halaman',
            items: [
                { title: 'Hero section', icon: LayoutTemplate, url: '/admin/hero-section' },
                { title: 'Gallery', icon: Images, url: '/admin/gallery' },
                { title: 'Gallery Wedding', icon: Film, url: '/admin/wedding-gallery' },
                { title: 'Testimony', icon: MessageSquareQuote, url: '/admin/testimony' },
                { title: 'Faq section', icon: MessageCircleQuestion, url: '/admin/faq-section' },
            ],
        },
        {
            label: 'Data villa',
            items: [
                { title: 'Package', icon: Package, url: '/admin/package' },
                { title: 'Logo', icon: Shapes, url: '/admin/logo' },
                { title: 'Season', icon: CalendarRange, url: '/admin/seasons' },
                { title: 'Rental Options', icon: BedDouble, url: '/admin/rental-options' },
                { title: 'Addon', icon: PackagePlus, url: '/admin/addon' },
                { title: 'Facility', icon: ConciergeBell, url: '/admin/facility' },
                { title: 'Specification', icon: ClipboardList, url: '/admin/specification' },
                { title: 'Wisata Terdekat', icon: MapPinned, url: '/admin/wisata-terdekat' },
                { title: 'Kelola Alasan', icon: FileQuestion, url: '/admin/reasons' },
                { title: 'Kelola Aturan', icon: Scale, url: '/admin/rules' },
                { title: 'Kelola Voucher', icon: TicketPercent, url: '/admin/vouchers' },
            ],
        },
        {
            label: 'Data user',
            items: [
                { title: 'Users', icon: Users, url: '/admin/users' },
                { title: 'Messages', icon: Inbox, url: '/admin/messages' },
                { title: 'Bookings', icon: CalendarCheck, url: '/admin/bookings' },
                { title: 'Event Bookings', icon: PartyPopper, url: '/admin/event-bookings' },
                { title: 'Request Event Bookings', icon: CalendarPlus, url: '/admin/request-event-bookings' },
                { title: 'Payments', icon: CreditCard, url: '/admin/payments' },
            ],
        },
        {
            label: 'Pengaturan',
            items: [
                { title: 'Application Setting', icon: Settings, url: '/admin/application' },
                { title: 'Whatsapp Template Setting', icon: MessageSquareText, url: '/admin/whatsapp-template' },
            ],
        },
    ],
};

const GROUPS_KEY = 'va_sb_groups';

const readGroupState = () => {
    try {
        return JSON.parse(localStorage.getItem(GROUPS_KEY)) ?? {};
    } catch {
        return {};
    }
};

// Logo dinamis dari Application Setting; fallback ke file lokal lalu huruf inisial
function BrandMark({ logoUrl, title }) {
    const [failed, setFailed] = useState(false);
    const src = logoUrl || '/images/logo_villa.jpg';

    useEffect(() => {
        setFailed(false);
    }, [src]);

    return (
        <span className="va-sb__mark">
            {failed ? (
                (title || 'V').charAt(0).toUpperCase()
            ) : (
                <img
                    src={src}
                    alt={title || 'Villa Arira'}
                    onError={() => setFailed(true)}
                />
            )}
        </span>
    );
}

// Dipisah agar update jam setiap detik tidak menyebabkan re-render seluruh layout/halaman
function AdminClock() {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    return (
        <div className="va-adm-clock">
            <Clock size={16} strokeWidth={1.5} />
            <span className="va-adm-date va-hide-sm">
                {now.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
            {now
                .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                .replace(/\./g, ':')}
        </div>
    );
}

export default function AdminPanelLayout({ children, role = 'admin' }) {
    const location = useLocation();
    const navigate = useNavigate();
    const { logout, user } = useAuth();
    const { get } = useFetch();

    const [collapsed, setCollapsed] = useState(false); // desktop: mode ikon
    const [mobileOpen, setMobileOpen] = useState(false); // mobile: drawer
    const [menuOpen, setMenuOpen] = useState(false); // menu akun
    const [groupState, setGroupState] = useState(readGroupState); // grup yang dilipat
    const footRef = useRef(null);

    // Ambil logo & nama aplikasi dari Application Setting
    const { data: appSetting } = useQuery({
        queryKey: ['application-setting'],
        queryFn: async () => {
            const resp = await get('application');
            if (!resp.status) return null;
            const raw = resp.data?.data ?? resp.data;
            return Array.isArray(raw) ? raw[0] : raw;
        },
        staleTime: 5 * 60 * 1000,
    });

    const appTitle = appSetting?.title || 'Villa Arira';
    const appLogo = appSetting?.logo || '';

    const groups = menuItems[role] ?? [];

    // Menu aktif juga berlaku untuk halaman turunannya (mis. /admin/package/3)
    const isActive = (url) => location.pathname === url || location.pathname.startsWith(`${url}/`);
    const activeGroup = groups.find((g) => g.items.some((i) => isActive(i.url)));
    const activeItem = activeGroup?.items.find((i) => isActive(i.url));

    const isGroupOpen = (label) => groupState[label] !== false;

    const toggleGroup = (label) => {
        setGroupState((prev) => {
            const next = { ...prev, [label]: prev[label] === false };
            try {
                localStorage.setItem(GROUPS_KEY, JSON.stringify(next));
            } catch { /* abaikan jika storage penuh / dinonaktifkan */ }
            return next;
        });
    };

    useEffect(() => {
        if (!user) navigate('/');
    }, [user, navigate]);

    useEffect(() => {
        if (activeGroup && groupState[activeGroup.label] === false) toggleGroup(activeGroup.label);
    }, [location.pathname]);

    useEffect(() => {
        const onDown = (e) => {
            if (footRef.current && !footRef.current.contains(e.target)) setMenuOpen(false);
        };
        const onKey = (e) => {
            if (e.key === 'Escape') {
                setMenuOpen(false);
                setMobileOpen(false);
            }
        };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, []);

    const profile = user?.user ?? user ?? {};
    const displayName = profile.username || profile.name || 'Admin';
    const email = profile.email || '';
    const initials =
        displayName.split(' ').map((w) => w.charAt(0)).join('').toUpperCase().slice(0, 2) || 'AD';

    const toggleSidebar = () => {
        if (window.innerWidth <= 900) setMobileOpen((o) => !o);
        else setCollapsed((c) => !c);
    };

    const exit = () => {
        logout();
        setTimeout(() => navigate('/'), 1000);
    };

    const menuItemStyle = {
        width: '100%',
        background: 'transparent',
        border: 0,
        color: 'inherit',
        font: 'inherit',
        textDecoration: 'none',
    };

    return (
        <div className="va-shell">
            <div className="va-sb-overlay" data-open={mobileOpen} onClick={() => setMobileOpen(false)} />

            <aside className="va-ink va-sb" data-collapsed={collapsed} data-open={mobileOpen}>
                <div className="va-sb__head">
                    <BrandMark logoUrl={appLogo} title={appTitle} />
                    <div className="va-sb__brand va-sb__label">
                        <strong>{appTitle}</strong>
                        <small>{role} panel</small>
                    </div>
                </div>

                <nav className="va-sb__nav" aria-label="Menu admin">
                    {groups.map((group) => {
                        const open = isGroupOpen(group.label);
                        return (
                            <div key={group.label} className="va-sb__group" data-open={open}>
                                <button
                                    type="button"
                                    className="va-sb__grouphead va-sb__label"
                                    aria-expanded={open}
                                    onClick={() => toggleGroup(group.label)}
                                >
                                    {group.label}
                                    <ChevronDown size={14} />
                                </button>

                                <div className="va-sb__listwrap">
                                    <ul className="va-sb__list">
                                        {group.items.map((item) => (
                                            <li key={item.url}>
                                                <Link
                                                    to={item.url}
                                                    className="va-sb__link"
                                                    data-active={isActive(item.url)}
                                                    aria-current={isActive(item.url) ? 'page' : undefined}
                                                    title={item.title}
                                                    tabIndex={open ? 0 : -1}
                                                    onClick={() => setMobileOpen(false)}
                                                >
                                                    <item.icon size={18} strokeWidth={1.6} />
                                                    <span className="va-sb__label">{item.title}</span>
                                                </Link>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        );
                    })}
                </nav>

                <div className="va-sb__foot" ref={footRef}>
                    {menuOpen && (
                        <div className="va-pop va-menu va-sb__menu">
                            <div className="va-menu__label">{email || displayName}</div>
                            <a className="va-menu__item" style={menuItemStyle} href="/" target="_blank" rel="noopener noreferrer">
                                <ExternalLink size={16} />
                                <span>Lihat website</span>
                            </a>
                            <button type="button" className="va-menu__item" style={menuItemStyle} onClick={exit}>
                                <LogOut size={16} />
                                <span>Keluar</span>
                            </button>
                        </div>
                    )}
                    <button type="button" className="va-sb__user" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen}>
                        <span className="va-sb__avatar">{initials}</span>
                        <span className="va-sb__who va-sb__label">
                            <strong>{displayName}</strong>
                            <small>{email || `Role: ${role}`}</small>
                        </span>
                        <ChevronsUpDown size={16} className="va-sb__label" style={{ flex: 'none' }} />
                    </button>
                </div>
            </aside>

            <main className="va-paper va-adm-main">
                <header className="va-adm-top">
                    <div className="va-adm-top__left">
                        <button type="button" className="va-icon-btn va-icon-btn--sm" onClick={toggleSidebar} aria-label="Buka/tutup sidebar">
                            <PanelLeft size={18} strokeWidth={1.6} />
                        </button>
                        <div className="va-crumb">
                            {activeGroup && <span>{activeGroup.label} /</span>}
                            <strong>{activeItem?.title ?? 'Admin dashboard'}</strong>
                        </div>
                    </div>

                    <div className="va-adm-top__right">
                        <a className="va-btn va-btn--ghost va-btn--sm va-hide-sm" href="/" target="_blank" rel="noopener noreferrer">
                            Lihat website <ExternalLink size={14} />
                        </a>
                        <AdminClock />
                    </div>
                </header>

                <div className="va-adm-body">{children ?? <Outlet />}</div>
            </main>
        </div>
    );
}