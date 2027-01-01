"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import CartModal from "@/components/CartModal";
import { FiShoppingCart, FiPackage } from "react-icons/fi";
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
          <FiPackage className={styles.logoIcon} />
          Warehouse
        </div>
        <div className={styles.headerActions}>
          <button
            className={styles.cartBtn}
            onClick={() => setIsCartOpen(true)}
            aria-label="Open cart"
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
