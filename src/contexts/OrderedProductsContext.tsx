"use client";

import React, { createContext, useContext, ReactNode } from "react";
import { useUserOrderedProducts } from "@/hooks/useUserOrderedProducts";

interface OrderedProductsContextType {
  orderedProductIds: number[];
  isLoading: boolean;
  isProductOrdered: (productId: number) => boolean;
}

const OrderedProductsContext = createContext<OrderedProductsContextType | undefined>(
  undefined
);

export function useOrderedProducts() {
  const context = useContext(OrderedProductsContext);
  if (!context) {
    throw new Error(
      "useOrderedProducts must be used within an OrderedProductsProvider"
    );
  }
  return context;
}

interface OrderedProductsProviderProps {
  children: ReactNode;
}

export function OrderedProductsProvider({
  children,
}: OrderedProductsProviderProps) {
  const { orderedProductIds, isLoading, isProductOrdered } = useUserOrderedProducts();

  return (
    <OrderedProductsContext.Provider
      value={{ orderedProductIds, isLoading, isProductOrdered }}
    >
      {children}
    </OrderedProductsContext.Provider>
  );
}


