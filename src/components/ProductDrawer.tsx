"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import ProductActions from "@/components/ProductActions";
import RelatedProductsSlider from "@/components/RelatedProductsSlider";
import styles from "./ProductDrawer.module.scss";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface Product {
  id: number;
  title: string;
  price: number | string;
  category: string;
  image: string;
  description: string;
  availability: boolean;
}

interface ProductDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  productId: number | null;
}

export default function ProductDrawer({
  isOpen,
  onClose,
  productId,
}: ProductDrawerProps) {
  const [currentProductId, setCurrentProductId] = useState<number | null>(productId);
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [shouldRender, setShouldRender] = useState(isOpen);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
    } else if (shouldRender) {
      setIsClosing(true);
      const timer = setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
        setProduct(null);
        setRelatedProducts([]);
        setCurrentProductId(null);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && productId) {
      setCurrentProductId(productId);
    }
  }, [isOpen, productId]);

  useEffect(() => {
    if (isOpen && currentProductId) {
      fetchProductData(currentProductId);
    }
  }, [isOpen, currentProductId]);

  const fetchProductData = async (id: number) => {
    setIsLoading(true);
    setError(null);

    try {
      const [productRes, relatedRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/products/${id}`),
        fetch(`${API_BASE_URL}/api/products/${id}/related?limit=4`),
      ]);

      if (!productRes.ok) {
        throw new Error("Failed to fetch product");
      }

      const productData: Product = await productRes.json();
      setProduct(productData);

      if (relatedRes.ok) {
        const relatedData = await relatedRes.json();
        setRelatedProducts(relatedData.products || []);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load product");
      console.error("Error fetching product:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRelatedProductClick = (relatedProductId: number) => {
    setCurrentProductId(relatedProductId);
  };

  if (!shouldRender || !mounted) return null;

  const price =
    product && typeof product.price === "string"
      ? Number(product.price)
      : product?.price;
  const displayPrice =
    price !== undefined && Number.isFinite(price) ? price : null;

  const drawerContent = (
    <>
      <div
        className={`${styles.overlay} ${isClosing ? styles.overlayClosing : ""}`}
        onClick={onClose}
      />
      <div
        className={`${styles.drawer} ${isClosing ? styles.drawerClosing : ""}`}
      >
        <div className={styles.header}>
          <button className={styles.closeButton} onClick={onClose}>
            ×
          </button>
        </div>

        <div className={styles.content}>
          {isLoading && (
            <div className={styles.loading}>Loading product...</div>
          )}

          {error && <div className={styles.error}>{error}</div>}

          {product && (
            <>
              <div className={styles.productContent}>
                <div className={styles.imageSection}>
                  <img
                    src={product.image}
                    alt={product.title}
                    className={styles.image}
                  />
                </div>

                <div className={styles.infoSection}>
                  <h1 className={styles.title}>{product.title}</h1>
                  <div className={styles.priceRow}>
                    {displayPrice !== null && (
                      <span className={styles.price}>
                        ${Number(displayPrice).toFixed(2)}
                      </span>
                    )}
                    <span
                      className={`${styles.stockBadge} ${
                        product.availability ? styles.inStock : styles.outOfStock
                      }`}
                    >
                      {product.availability ? "In Stock" : "Out of Stock"}
                    </span>
                  </div>
                  <div className={styles.descriptionSection}>
                    <h2 className={styles.descriptionLabel}>Description</h2>
                    <p className={styles.description}>{product.description}</p>
                  </div>

                  <ProductActions productId={product.id} product={product} />
                </div>
              </div>

              {relatedProducts.length > 0 && (
                <div className={styles.relatedProducts}>
                  <RelatedProductsSlider 
                    products={relatedProducts} 
                    onProductClick={handleRelatedProductClick}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );

  return createPortal(drawerContent, document.body);
}

