import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  Heart,
  History,
  Home,
  Images,
  LayoutDashboard,
  LogIn,
  LogOut,
  Mail,
  Menu,
  User,
  UserPlus,
} from "lucide-react";
import Cart from "./Cart";
import "../assets/styles/villa.css";
import { useAuth } from "../hooks/useAuth";
import useFetch from "../hooks/useFetch";

const MY_BOOKINGS_ENDPOINT = "my-bookings";
const MY_EVENT_BOOKINGS_ENDPOINT = "my-event-bookings";
const MY_EVENT_REQUESTS_ENDPOINT = "my-event-requests";
const HISTORY_PATH = "/riwayat-pesanan";

const HERO_PAGES = ["/", "/wedding"];

const menuItems = [
  { name: "Home", to: "/", end: true },
  { name: "Booking", to: "/booking" },
  { name: "Wedding", to: "/wedding", highlight: true },
  { name: "Gallery", to: "/gallery" },
  { name: "Contact", to: "/contact" },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef(null);

  const { user, logout } = useAuth();
  const { get } = useFetch();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const username = user?.user?.username;

  const { data: hasAnyHistory = false } = useQuery({
    queryKey: ["my-history-exists", user?.user?.id ?? username],
    enabled: Boolean(user),
    retry: false,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const [villaResp, eventResp, reqResp] = await Promise.all([
        get(`${MY_BOOKINGS_ENDPOINT}?page=1&size=1`).catch(() => ({ status: false })),
        get(`${MY_EVENT_BOOKINGS_ENDPOINT}?page=1&size=1`).catch(() => ({ status: false })),
        get(`${MY_EVENT_REQUESTS_ENDPOINT}?page=1&size=1`).catch(() => ({ status: false })),
      ]);

      const countItems = (resp) => {
        if (!resp?.status) return 0;
        const list = resp.data?.data ?? resp.data;
        return (
          resp.data?.pagination?.total_items ??
          (Array.isArray(list) ? list.length : 0)
        );
      };

      const total = countItems(villaResp) + countItems(eventResp) + countItems(reqResp);
      return total > 0;
    },
  });

  const hasBooked = Boolean(user) && hasAnyHistory;

  useEffect(() => {
    const onScroll = () => {
      const s = window.scrollY > 80;
      setScrolled(s);
      if (!s) {
        setCartOpen(false);
        setUserMenuOpen(false);
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);
  const showNav = !HERO_PAGES.includes(pathname) || scrolled;

  useEffect(() => {
    const handleClickOutside = (e) => {
      setCartOpen(false);
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    window.addEventListener("click", handleClickOutside);
    return () => window.removeEventListener("click", handleClickOutside);
  }, []);

  useEffect(() => {
    setSheetOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!sheetOpen && !userMenuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setSheetOpen(false);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, userMenuOpen]);

  const exit = () => {
    setSheetOpen(false);
    setUserMenuOpen(false);
    logout();
    setTimeout(() => navigate("/"), 1000);
  };

  const brandClick = () => {
    if (pathname === "/") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const moreActive =
    sheetOpen || pathname === "/contact" || pathname === HISTORY_PATH;

  const dropdownItemStyle = {
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
    width: "100%",
    padding: "0.6rem 0.85rem",
    borderRadius: 0,
    fontSize: "0.88rem",
    fontWeight: 500,
    textDecoration: "none",
    color: "inherit",
    background: "transparent",
    border: "none",
    cursor: "pointer",
    textAlign: "left",
    transition: "background 0.15s ease",
  };

  return (
    <>
      <nav
        className="va-nav"
        data-visible={showNav}
        aria-label="Navigasi utama"
      >
        <Link to="/" className="va-brand" onClick={brandClick}>
          Villa Arira
        </Link>

        <ul className="va-nav__menu">
          {menuItems.map((item) => (
            <li key={item.name}>
              {item.highlight ? (
                <Link to={item.to} className="va-nav__wedding">
                  <Heart size={15} /> {item.name}
                </Link>
              ) : (
                <NavLink to={item.to} end={item.end} className="va-nav__link">
                  {item.name}
                </NavLink>
              )}
            </li>
          ))}
        </ul>

        <div className="va-nav__actions">
          {user ? (
            <div
              ref={userMenuRef}
              style={{ position: "relative", display: "inline-flex" }}
            >
              <button
                type="button"
                className="va-nav__user"
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                onClick={(e) => {
                  e.stopPropagation();
                  setUserMenuOpen((prev) => !prev);
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.45rem",
                  cursor: "pointer",
                  background: "transparent",
                  border: "1px solid currentColor",
                  borderRadius: 0,
                  padding: "0.38rem 0.85rem",
                  font: "inherit",
                }}
              >
                <User size={15} />
                <span>{username}</span>
                <ChevronDown
                  size={14}
                  style={{
                    transform: userMenuOpen ? "rotate(180deg)" : "rotate(0deg)",
                    transition: "transform 0.2s ease",
                  }}
                />
              </button>

              {userMenuOpen && (
                <div
                  className="va-paper"
                  role="menu"
                  aria-label="Menu pengguna"
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: "absolute",
                    top: "calc(100% + 0.6rem)",
                    right: 0,
                    minWidth: "220px",
                    padding: "0.45rem",
                    borderRadius: 0,
                    boxShadow: "0 14px 36px rgba(0, 0, 0, 0.16)",
                    border: "1px solid rgba(0, 0, 0, 0.12)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.2rem",
                    zIndex: 1000,
                  }}
                >
                  <div
                    style={{
                      padding: "0.5rem 0.85rem 0.65rem",
                      borderBottom: "1px solid rgba(0, 0, 0, 0.08)",
                      marginBottom: "0.2rem",
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: "0.92rem" }}>
                      {username}
                    </div>
                    <small className="va-muted" style={{ fontSize: "0.75rem" }}>
                      {user?.user?.email || "Akun Anda"}
                    </small>
                  </div>

                  <Link
                    to="/booking#cek-jadwal"
                    role="menuitem"
                    style={dropdownItemStyle}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.background = "rgba(0,0,0,0.05)")
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.background = "transparent")
                    }
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <CalendarCheck size={16} />
                    <span>Booking</span>
                  </Link>

                  {hasBooked && (
                    <Link
                      to={HISTORY_PATH}
                      role="menuitem"
                      style={dropdownItemStyle}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.background = "rgba(0,0,0,0.05)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.background = "transparent")
                      }
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <History size={16} />
                      <span>Riwayat Booking</span>
                    </Link>
                  )}

                  {user?.user?.role == "admin" && (
                    <Link
                      to="/admin/hero-section"
                      role="menuitem"
                      style={dropdownItemStyle}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.background = "rgba(0,0,0,0.05)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.background = "transparent")
                      }
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <LayoutDashboard size={16} />
                      <span>Dashboard</span>
                    </Link>
                  )}

                  <div
                    style={{
                      height: "1px",
                      background: "rgba(0, 0, 0, 0.08)",
                      margin: "0.2rem 0",
                    }}
                  />

                  <button
                    type="button"
                    role="menuitem"
                    style={{ ...dropdownItemStyle, color: "#b91c1c" }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.background = "rgba(185,28,28,0.08)")
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.background = "transparent")
                    }
                    onClick={exit}
                  >
                    <LogOut size={16} />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link to="/login" className="va-btn va-btn--ghost va-btn--sm">
                Login
              </Link>
              <Link to="/register" className="va-btn va-btn--sm">
                Register
              </Link>
            </>
          )}
        </div>

        <Cart display={cartOpen ? "flex" : "none"} />
      </nav>

      <nav className="va-paper va-tabbar" aria-label="Navigasi utama">
        <NavLink to="/" end className="va-tab-item">
          <Home size={20} strokeWidth={1.6} />
          <span>Home</span>
        </NavLink>
        <NavLink to="/booking" className="va-tab-item">
          <CalendarCheck size={20} strokeWidth={1.6} />
          <span>Booking</span>
        </NavLink>
        <NavLink to="/wedding" className="va-tab-item va-tab-item--wedding">
          <span className="va-tab-item__icon">
            <Heart size={22} />
          </span>
          <span>Wedding</span>
        </NavLink>
        <NavLink to="/gallery" className="va-tab-item">
          <Images size={20} strokeWidth={1.6} />
          <span>Galeri</span>
        </NavLink>
        <button
          type="button"
          className="va-tab-item"
          aria-current={moreActive ? "page" : undefined}
          aria-expanded={sheetOpen}
          aria-haspopup="dialog"
          onClick={() => setSheetOpen((o) => !o)}
        >
          <Menu size={20} strokeWidth={1.6} />
          <span>Lainnya</span>
        </button>
      </nav>

      {sheetOpen && (
        <>
          <div
            className="va-sheet-overlay"
            onClick={() => setSheetOpen(false)}
          />
          <div
            className="va-paper va-sheet"
            role="dialog"
            aria-label="Menu lainnya"
          >
            {user && (
              <div className="va-sheet__user">
                <span className="va-sb__avatar">
                  {(username ?? "?").charAt(0).toUpperCase()}
                </span>
                <div>
                  <strong>{username}</strong>
                  <small>Akun Anda</small>
                </div>
              </div>
            )}

            <Link to="/contact" className="va-sheet__link">
              <Mail size={20} strokeWidth={1.5} /> Contact
              <ChevronRight size={18} />
            </Link>
            {hasBooked && (
              <Link to={HISTORY_PATH} className="va-sheet__link">
                <History size={20} strokeWidth={1.5} /> Riwayat Booking
                <ChevronRight size={18} />
              </Link>
            )}

            {user ? (
              <button type="button" className="va-sheet__link" onClick={exit}>
                <LogOut size={20} strokeWidth={1.5} /> Logout
              </button>
            ) : (
              <div className="va-sheet__auth">
                <Link to="/login" className="va-btn va-btn--ghost">
                  <LogIn size={16} /> Login
                </Link>
                <Link to="/register" className="va-btn">
                  <UserPlus size={16} /> Register
                </Link>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}