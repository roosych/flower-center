import { ProductModal } from "@/components/product-modal";

/**
 * The window itself lives here, around both the grey shapes (loading.tsx) and the product (page.tsx): one window
 * that fills in. With a window in each, the second replaced the first and the window opened twice.
 */
export default function ProductOverlayLayout({ children }: { children: React.ReactNode }) {
  return <ProductModal>{children}</ProductModal>;
}
