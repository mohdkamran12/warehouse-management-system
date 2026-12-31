"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export function useUserOrderedProducts() {
  const { user } = useAuth();
  const [orderedProductIds, setOrderedProductIds] = useState<number[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchOrderedProducts = async () => {
      if (!user?.id) {
        setOrderedProductIds([]);
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/orders/user-ordered-products?userId=${user.id}`
        );

        if (response.ok) {
          const data = await response.json();
          setOrderedProductIds(data.productIds || []);
        } else {
          console.error("Failed to fetch ordered products");
          setOrderedProductIds([]);
        }
      } catch (error) {
        console.error("Error fetching ordered products:", error);
        setOrderedProductIds([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchOrderedProducts();
  }, [user?.id]);

  return {
    orderedProductIds,
    isLoading,
    isProductOrdered: (productId: number) =>
      orderedProductIds.includes(productId),
  };
}
