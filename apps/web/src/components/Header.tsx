import type { ReactNode } from "react";
import { Link } from "react-router";

import styles from "./Header.module.css";

type HeaderProps = {
  homeHref: string;
  onLogout?: () => void | Promise<void>;
  rightSlot?: ReactNode;
  /** ロゴの横に表示する短いラベル（例: "管理者"） */
  badge?: string;
};

const NAV_ITEMS = [
  { href: "/home", label: "ホーム", icon: "/assets/icons/icon_home_flag.svg" },
  { href: "/admin", label: "管理者画面", icon: "/assets/icons/icon_dashboard.svg" },
];

export default function Header({ homeHref, onLogout, rightSlot, badge }: HeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.headerLeft}>
        <Link to={homeHref} className={styles.logo}>
          <img
            src="/assets/visuals/servicelogo-texticon.png"
            alt="もうじゅうがりAIこうよ"
            className={styles.logoImg}
          />
        </Link>
        {badge && <span className={styles.badge}>{badge}</span>}
        {onLogout && (
          <nav className={styles.nav}>
            {NAV_ITEMS.map((item) => (
              <Link key={item.href} to={item.href} className={styles.navLink}>
                <img src={item.icon} alt="" className={styles.navIcon} />
                <span className={styles.navLabel}>{item.label}</span>
              </Link>
            ))}
          </nav>
        )}
      </div>
      {(rightSlot || onLogout) && (
        <div className={styles.headerRight}>
          {rightSlot}
          {onLogout && (
            <button className={styles.logoutButton} onClick={() => void onLogout()}>
              ログアウト
            </button>
          )}
        </div>
      )}
    </header>
  );
}
