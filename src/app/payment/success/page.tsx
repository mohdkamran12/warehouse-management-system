"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import styles from "./page.module.scss";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export default function PaymentSuccessPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isVerifying, setIsVerifying] = useState(true);
  const [isValid, setIsValid] = useState(false);
  const sessionId = searchParams.get("session_id");
  const productId = searchParams.get("product_id");

  useEffect(() => {
    const verifyPayment = async () => {
      if (!sessionId) {
        setIsVerifying(false);
        setIsValid(false);
        return;
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/payments/verify-session?session_id=${sessionId}`
        );

        if (response.ok) {
          setIsValid(true);
        } else {
          setIsValid(false);
        }
      } catch (error) {
        console.error("Error verifying payment:", error);
        setIsValid(false);
      } finally {
        setIsVerifying(false);
      }
    };

    verifyPayment();
  }, [sessionId]);

  if (isVerifying) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.loading}>Verifying payment...</div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {isValid ? (
          <div className={styles.success}>
            <div className={styles.icon}>✓</div>
            <h1>Payment Successful!</h1>
            <p>
              Thank you for your purchase. Your payment has been processed
              successfully.
            </p>
            <div className={styles.actions}>
              {productId && (
                <Link href={`/products/${productId}`} className={styles.button}>
                  View Product
                </Link>
              )}
              <Link href="/" className={styles.buttonSecondary}>
                Back to Home
              </Link>
            </div>
          </div>
        ) : (
          <div className={styles.error}>
            <h1>Payment Verification Failed</h1>
            <p>
              We couldn't verify your payment. Please contact support if you
              were charged.
            </p>
            <div className={styles.actions}>
              <Link href="/" className={styles.button}>
                Back to Home
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
