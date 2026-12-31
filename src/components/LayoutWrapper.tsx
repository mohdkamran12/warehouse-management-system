"use client";

import ProductHeader from "@/components/ProductHeader";
import { usePathname } from "next/navigation";
import styles from "./LayoutWrapper.module.scss";

interface LayoutWrapperProps {
  children: React.ReactNode;
}

export default function LayoutWrapper({ children }: LayoutWrapperProps) {
  const pathname = usePathname();
  
  const isLoginPage = pathname === "/login";

  if (isLoginPage) {
    return <>{children}</>;
  }

  return (
    <>
      <header className={styles.headerContainer}>
        <div className={styles.headerInner}>
          <ProductHeader />
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </>
  );
}

