"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import styles from "../success/page.module.scss";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export default function PaymentCancelledPage() {
  const searchParams = useSearchParams();
  const [isUpdating, setIsUpdating] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const orderId = searchParams.get("order_id");

  useEffect(() => {
    const updateOrderStatus = async () => {
      if (!orderId) {
        setIsUpdating(false);
        setError("No order ID provided");
        return;
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/payments/cancel-order`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ orderId: parseInt(orderId) }),
          }
        );

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || "Failed to cancel order");
        }
      } catch (error: any) {
        console.error("Error cancelling order:", error);
        setError(error.message);
      } finally {
        setIsUpdating(false);
      }
    };

    updateOrderStatus();
  }, [orderId]);

  if (isUpdating) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.loading}>Processing cancellation...</div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.error}>
          <div className={styles.icon}>✕</div>
          <h1>Payment Cancelled</h1>
          <p>
            Your payment was cancelled. No charges have been made to your
            account.
          </p>
          {error && (
            <p className={styles.errorMessage}>
              Note: {error}
            </p>
          )}
          <div className={styles.actions}>
            <Link href="/" className={styles.button}>
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

