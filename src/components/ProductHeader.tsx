"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import CartModal from "@/components/CartModal";
import { FiShoppingCart, FiMoon, FiBell } from "react-icons/fi";
import styles from "./ProductHeader.module.scss";

export default function ProductHeader() {
  const { logout } = useAuth();
  const { getTotalItems } = useCart();
  const [isCartOpen, setIsCartOpen] = useState(false);

  const cartItemCount = getTotalItems();

  return (
    <>
      <div className={styles.header}>
        <div className={styles.logo}>
          <img
            src="/images/codeyard-high-resolution-logo-transparent.png"
            alt="Codeguard"
            className={styles.logoImage}
          />
        </div>
        <div className={styles.headerActions}>
          <button
            className={styles.iconBtn}
            onClick={() => {}}
            aria-label="Toggle dark mode"
            title="Toggle dark mode"
          >
            <FiMoon className={styles.icon} />
          </button>
          <button
            className={styles.iconBtn}
            onClick={() => {}}
            aria-label="Notifications"
            title="Notifications"
          >
            <FiBell className={styles.icon} />
          </button>
          <button
            className={styles.cartBtn}
            onClick={() => setIsCartOpen(true)}
          >
            <FiShoppingCart className={styles.cartIcon} />
            {cartItemCount > 0 && (
              <span className={styles.cartBadge}>{cartItemCount}</span>
            )}
          </button>
          <button className={styles.logoutBtn} onClick={logout}>
            Logout
          </button>
        </div>
      </div>
      <CartModal isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />
    </>
  );
}
