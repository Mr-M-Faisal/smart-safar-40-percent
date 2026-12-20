"use client";
import { displayName } from "../../lib/accountLabel";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "../common/SmartLink";
import { usePathname, useRouter } from "next/navigation";
import { BusFront, Bell, ChartNoAxesCombined, History, House, LogOut, MapPinned, MoreHorizontal, Route, Settings, Ticket, UserRound, Users, X } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { clearAccessToken, getAccessToken } from "../../lib/auth/token";
import { getProfile, getRoleHome } from "../../services/authService";
import { clearPrivateSnapshots } from "../../lib/live-map/liveMapStorage";
import { ProfileContext } from "../../hooks/useProfileContext";
import { PageSkeleton } from "../common/SectionSkeleton";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { BrandMark } from "../common/BrandMark";
import { PwaInstallAction } from "../pwa/PwaInstallAction";

const commuter = [
  { href: "/", label: "Home", icon: House },
  { href: "/live-map", label: "Live Buses", shortLabel: "Buses", icon: BusFront },
  { href: "/routes", label: "Routes", icon: Route },
];
const driver = [
  { href: "/driver/dashboard", label: "Home", icon: House },
  { href: "/driver/route", label: "Route", icon: MapPinned },
  { href: "/driver/tracking", label: "Track", icon: BusFront },
];
const admin = [
  { href: "/admin/dashboard", label: "Dashboard", icon: ChartNoAxesCombined },
  { href: "/admin/buses", label: "Buses", icon: BusFront },
  { href: "/admin/routes", label: "Routes", icon: Route },
  { href: "/admin/users", label: "Driver Management", shortLabel: "Drivers", icon: Users },
  { href: "/admin/stops", label: "Stops", icon: MapPinned },

];

function motionSafeScrollBehavior() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

function Navigation({ items, pathname, activeHash, onNavigate, onMore, moreOpen = false, mobile = false }) {
  return <nav aria-label={mobile ? "Mobile app navigation" : "Application navigation"} className={mobile ? "app-bottom-nav" : "app-desktop-nav"}>
    {items.map(({ href, label, shortLabel, icon: Icon, action }) => {
      if (action === "more") return <button key={action} type="button" onClick={(event) => onMore?.(event)} aria-expanded={moreOpen} className={moreOpen ? "app-nav-link is-active" : "app-nav-link"}><Icon size={mobile ? 20 : 18} /><span>{label}</span></button>;
      const [path, fragment] = href.split("#");
      const sameSection = items.some((item) => item.href?.startsWith(path + "#"));
      const active = fragment
        ? pathname === path && activeHash === `#${fragment}`
        : (!activeHash || !sameSection) && (path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(path + "/"));
      return <Link key={href} href={href} onClick={(event) => onNavigate?.(event, href)} aria-current={active ? "page" : undefined} className={active ? "app-nav-link is-active" : "app-nav-link"}><Icon size={mobile ? 20 : 18} /><span>{mobile && shortLabel ? shortLabel : label}</span></Link>;
    })}
  </nav>;
}function allowed(path, role) {
  if (path.startsWith("/admin")) return role === "admin";
  if (path.startsWith("/driver")) return role === "driver";
  return true;
}

export function AppExperience({ children }) {
  const { token } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState({ token: null, user: null, error: "" });
  const [retry, setRetry] = useState(0);
  const [accountOpen, setAccountOpen] = useState(false);
  const [driverMoreOpen, setDriverMoreOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [activeHash, setActiveHash] = useState("");
  const accountRef = useRef(null);
  const driverMoreRef = useRef(null);
  const driverMoreTriggerRef = useRef(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    getProfile().then(user => { if (active) setProfile({ token, user, error: "" }); }).catch(async (error) => {
      if (!active) return;
      if (active) setProfile({ token, user: null, error: [401, 403].includes(error.response?.status) ? "auth" : "load" });
    });
    return () => { active = false; };
  }, [token, retry]);

  const user = token && profile.token === token ? profile.user : null;
  const userId = user?._id || user?.id || user?.email;
  const error = token && profile.token === token ? profile.error : "";

  const authPage = pathname === "/login" || pathname === "/register";
  useEffect(() => {
    if (!user) return;
    if (authPage) {
      const requested = new URLSearchParams(window.location.search).get("redirect");
      const safe = requested?.startsWith("/") && !requested.startsWith("//") && !requested.startsWith("/login") && !requested.startsWith("/register") ? requested : "/";
      router.replace(getRoleHome(user.role, safe));
    } else if (pathname === "/" && user.role !== "commuter") router.replace(getRoleHome(user.role));
  }, [user, authPage, pathname, router]);

  useEffect(() => {
    const updateHash = () => setActiveHash(window.location.hash);
    updateHash();
    window.addEventListener("hashchange", updateHash);
    return () => window.removeEventListener("hashchange", updateHash);
  }, [pathname]);

  useEffect(() => {
    if (!accountOpen) return;
    const close = (event) => {
      if (!accountRef.current?.contains(event.target)) setAccountOpen(false);
    };
    const escape = (event) => { if (event.key === "Escape") { setAccountOpen(false); } };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [accountOpen]);

  useEffect(() => {
    if (!driverMoreOpen) return undefined;
    const closeDriverMore = (event) => {
      if (event.type === "keydown" && event.key !== "Escape") return;
      if (event.type === "pointerdown" && (driverMoreRef.current?.contains(event.target) || driverMoreTriggerRef.current?.contains(event.target))) return;
      setDriverMoreOpen(false);
      if (event.type === "keydown") driverMoreTriggerRef.current?.focus();
    };
    document.addEventListener("keydown", closeDriverMore);
    document.addEventListener("pointerdown", closeDriverMore);
    return () => {
      document.removeEventListener("keydown", closeDriverMore);
      document.removeEventListener("pointerdown", closeDriverMore);
    };
  }, [driverMoreOpen]);


  if (!token) return children;
  if (error === "load") return <div className="app-auth-state"><p>Unable to verify your account. Check your connection and try again.</p><button type="button" onClick={() => setRetry(n => n + 1)}>Try again</button></div>;
  if (error === "auth") return <div className="app-auth-state"><p>Your session has expired.</p><Link href="/login">Sign in</Link></div>;
  if (!user) return <PendingAccountShell />;
  if (!allowed(pathname, user.role)) return <div className="app-auth-state"><p>You don&apos;t have permission to access this page.</p><Link href={getRoleHome(user.role)}>Go to your dashboard</Link></div>;
  if (authPage || (pathname === "/" && user.role !== "commuter")) return <PendingAccountShell />;

  const role = user.role;
  const items = role === "admin" ? admin : role === "driver" ? driver : commuter;
  const mobileItems = role === "admin" ? admin : [...items, { href: "/profile", label: "Account", icon: UserRound }];
  const title = role === "admin" ? "Admin Panel" : role === "driver" ? "Driver Dashboard" : "Smart Safar";
  const initials = displayName(user)?.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "SS";
  function logout() { clearPrivateSnapshots(getAccessToken()); clearAccessToken(); setConfirmLogout(false); setAccountOpen(false); router.replace("/"); }
  function navigate(event, href) {
    const [path, hash] = href.split("#");
    if (!hash || path !== pathname) return;
    event.preventDefault();
    const target = document.getElementById(hash);
    if (target) {
      window.history.pushState(null, "", href);
      setActiveHash(`#${hash}`);
      target.scrollIntoView({ behavior: motionSafeScrollBehavior(), block: "start" });
    }
  }

  return <div className={"app-experience app-experience--" + role}>
    <header className="app-header">
      <div className="app-header-inner">
        <Link href={getRoleHome(role)} className="app-brand">
          <BrandMark size={34} />
          <span><strong>{title}</strong><small>{role === "commuter" ? "Faisalabad transit" : "Smart Safar"}</small></span>
        </Link>
        <div className="app-header-actions">
          <span className="app-role-label">{role === "admin" ? "Administrator" : role === "driver" ? "Driver mode" : "Commuter"}</span>
          <PwaInstallAction className="app-install-action" />
          <div className="app-account" ref={accountRef}>
            <button type="button" className="app-avatar" aria-label="Open profile menu" aria-expanded={accountOpen} onClick={() => { setAccountOpen((open) => !open); }}>{initials}</button>
            {accountOpen && <div className="app-account-menu" role="menu"><div className="app-account-summary"><strong>{displayName(user)}</strong><span>{user.email}</span></div><Link href="/profile" role="menuitem" onClick={() => setAccountOpen(false)}><UserRound size={17} /> Profile</Link><Link href="/settings" role="menuitem" onClick={() => setAccountOpen(false)}><Settings size={17} /> Settings</Link><button type="button" role="menuitem" onClick={() => { setAccountOpen(false); setConfirmLogout(true); }}><LogOut size={17} /> Log out</button></div>}
          </div>
        </div>
      </div>
    </header>
    <div className="app-frame"><aside className="app-sidebar"><Navigation items={items} pathname={pathname} activeHash={activeHash} onNavigate={navigate} /></aside><div className="app-content"><ProfileContext.Provider value={{ token, user }}>{children}</ProfileContext.Provider></div></div>
    <Navigation items={mobileItems} pathname={pathname} activeHash={activeHash} onNavigate={(event, href) => { setDriverMoreOpen(false); navigate(event, href); }} onMore={(event) => { driverMoreTriggerRef.current = event.currentTarget; setDriverMoreOpen((open) => !open); }} moreOpen={driverMoreOpen} mobile />
    {role === "driver" && driverMoreOpen && <section ref={driverMoreRef} className="app-driver-more-menu" aria-label="More driver tools"><Link href="/driver/route" onClick={() => setDriverMoreOpen(false)}><MapPinned size={18} /> Route</Link><Link href="/settings" onClick={() => setDriverMoreOpen(false)}><Settings size={18} /> Settings</Link><Link href="/profile" onClick={() => setDriverMoreOpen(false)}><UserRound size={18} /> Profile</Link><button type="button" onClick={() => { setDriverMoreOpen(false); setConfirmLogout(true); }}><LogOut size={18} /> Sign out</button></section>}
    {confirmLogout && <div className="app-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmLogout(false); }}><section className="app-logout-dialog" role="alertdialog" aria-modal="true" aria-labelledby="logout-title"><button type="button" className="app-dialog-close" aria-label="Close" onClick={() => setConfirmLogout(false)}><X size={18} /></button><span className="app-dialog-icon"><LogOut size={22} /></span><h2 id="logout-title">Log out?</h2><p>Are you sure you want to log out?</p><div><button type="button" onClick={() => setConfirmLogout(false)}>Cancel</button><button type="button" className="is-danger" onClick={logout}>Log out</button></div></section></div>}
  </div>;
}

function PendingAccountShell() {
  return <div className="app-experience"><header className="app-header"><div className="app-header-inner"><Link href="/" className="app-brand"><BrandMark size={34} /><strong>Smart Safar</strong></Link><nav aria-label="Transit navigation" className="flex gap-4"><Link href="/routes">Routes</Link><Link href="/live-map">Live Map</Link></nav></div></header><PageSkeleton title="Preparing your workspace" variant="stats" /></div>;
}
