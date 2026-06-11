'use client';

import { usePathname, useRouter } from 'next/navigation';
import { t, getLocale } from '@/lib/i18n';

const NAV_ITEMS = [
  { href: '/home', icon: '🏠', labelKey: 'navHome' as const },
  { href: '/groups', icon: '👥', labelKey: 'navGroups' as const },
  { href: '/polls', icon: '📊', labelKey: 'navPolls' as const },
  { href: '/profile', icon: '👤', labelKey: 'navProfile' as const },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const locale = getLocale();

  return (
    <>
      {children}
      <nav className="bottom-nav" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname.startsWith(item.href);
          return (
            <button
              key={item.href}
              className={`bottom-nav__item ${isActive ? 'bottom-nav__item--active' : ''}`}
              onClick={() => router.push(item.href)}
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="bottom-nav__icon">{item.icon}</span>
              <span>{t(item.labelKey, locale)}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
