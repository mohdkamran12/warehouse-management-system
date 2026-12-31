"use client";

import React, { useEffect, useState } from "react";
import styles from "./PaymentModal.module.scss";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

function generateIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `idempo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  productId: number;
  productName: string;
  amount: number;
  onSuccess?: () => void;
}

export default function PaymentModal({
  isOpen,
  onClose,
  productId,
  productName,
  amount,
  onSuccess,
}: PaymentModalProps) {
  const [isClosing, setIsClosing] = useState(false);
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");

  React.useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
      setError(null);
      setIdempotencyKey(generateIdempotencyKey());
    } else if (shouldRender) {
      setIsClosing(true);
      const timer = setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [isOpen, shouldRender]);

  const handleCheckout = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setError(null);

    try {
      const keyToSend = idempotencyKey || generateIdempotencyKey();
      setIdempotencyKey(keyToSend);

      const response = await fetch(
        `${API_BASE_URL}/api/payments/create-checkout`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": keyToSend,
          },
          body: JSON.stringify({
            productId,
            productName,
            amount: Math.round(amount * 100), // Convert to cents
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to create checkout session");
      }

      const data = await response.json();

      // Redirect to Stripe Checkout
      if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error("No checkout URL received");
      }
    } catch (err: any) {
      setError(err.message || "Failed to start checkout. Please try again.");
      console.error("Error creating checkout session:", err);
      setIsLoading(false);
    }
  };

  if (!shouldRender) return null;

  return (
    <div
      className={`${styles.overlay} ${isClosing ? styles.overlayClosing : ""}`}
      onClick={onClose}
    >
      <div
        className={`${styles.dialog} ${isClosing ? styles.dialogClosing : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <h2>Complete Payment</h2>
          <button className={styles.closeButton} onClick={onClose}>
            ×
          </button>
        </div>

        <div className={styles.content}>
          <div className={styles.productInfo}>
            <h3>{productName}</h3>
            <p className={styles.amount}>${amount.toFixed(2)}</p>
          </div>

          <p className={styles.description}>
            You will be redirected to Stripe Checkout to complete your payment
            securely.
          </p>

          {error && <div className={styles.error}>{error}</div>}

          <div className={styles.actions}>
            <button
              type="button"
              onClick={onClose}
              className={styles.cancelButton}
              disabled={isLoading}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCheckout}
              disabled={isLoading}
              className={styles.submitButton}
            >
              {isLoading ? "Loading..." : `Proceed to Checkout`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
