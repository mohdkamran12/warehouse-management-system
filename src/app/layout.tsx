import type { Metadata } from 'next';
import './globals.scss';
import { AuthProvider } from '@/contexts/AuthContext';
import { CartProvider } from '@/contexts/CartContext';
import { OrderedProductsProvider } from '@/contexts/OrderedProductsContext';
import { AuthGuard } from '@/components/AuthGuard';
import { ReduxProvider } from '@/components/ReduxProvider';
import LayoutWrapper from '@/components/LayoutWrapper';
import ScrollToTop from '@/components/ScrollToTop';

export const metadata: Metadata = {
  title: 'Product Catalog',
  description: 'Product Catalog Application'
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <CartProvider>
            <OrderedProductsProvider>
              <ReduxProvider>
                <AuthGuard>
                  <ScrollToTop />
                  <LayoutWrapper>{children}</LayoutWrapper>
                </AuthGuard>
              </ReduxProvider>
            </OrderedProductsProvider>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}


