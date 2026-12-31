"use client";

import { useCart } from "@/contexts/CartContext";
import { useOrderedProducts } from "@/contexts/OrderedProductsContext";
import styles from "./ProductCard.module.scss";

interface ProductCardProps {
  id: number;
  title: string;
  price: number;
  category: string;
  image: string;
  onProductClick?: (productId: number) => void;
}

export default function ProductCard({
  id,
  title,
  price,
  category,
  image,
  onProductClick,
}: ProductCardProps) {
  const { items } = useCart();
  const { isProductOrdered } = useOrderedProducts();
  
  const isInCart = items.some((item) => item.productId === id);
  const isOrdered = isProductOrdered(id);

  const handleClick = () => {
    if (onProductClick) {
      onProductClick(id);
    }
  };

  return (
    <div className={styles.card} onClick={handleClick}>
      <div className={styles.thumb}>
        <img src={image} alt={title} />
        {isInCart && <div className={styles.inCartBadge}>In Cart</div>}
        {isOrdered && !isInCart && <div className={styles.orderedBadge}>Ordered</div>}
      </div>
      <div className={styles.cardBody}>
        <div className={styles.title}>{title}</div>
        <div className={styles.meta}>{category}</div>
        <div className={styles.price}>${Number(price).toFixed(2)}</div>
      </div>
    </div>
  );
}

