import { NavLink, useLocation } from 'react-router-dom';
import { CalendarCheck, Dumbbell, Home, Link2, Utensils } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const TABS = [
  { to: '/today', label: 'Today', icon: Home },
  { to: '/move', label: 'Move', icon: Dumbbell },
  { to: '/fuel', label: 'Fuel', icon: Utensils },
  { to: '/chain', label: 'Chain', icon: Link2 },
  { to: '/check-in', label: 'Check-in', icon: CalendarCheck },
];

/** Pages without the member tabs: public pages, setup and Robbe's Feed. */
const HIDDEN = ['/', '/start', '/auth', '/reset-password', '/onboarding', '/privacy', '/terms', '/membership'];

/** Bottom tabs for members on a phone; the top bar covers desktop. */
const BottomNav = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (!user || HIDDEN.includes(pathname) || pathname.startsWith('/feed') || pathname.startsWith('/invite')) return null;

  return (
    <>
      <div className="h-20 md:hidden" aria-hidden="true" />
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-5">
          {TABS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[10px] tracking-[0.06em] uppercase ${isActive || pathname.startsWith(`${to}/`) ? 'text-foreground' : 'text-muted-foreground'}`}
            >
              <Icon className="h-5 w-5" strokeWidth={1.5} />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  );
};

export default BottomNav;
