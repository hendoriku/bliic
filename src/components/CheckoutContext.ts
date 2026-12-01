import { createContext } from "react";
// Null means no global block; product-specific availability and validated URL still apply.
export const CheckoutContext=createContext<string|null>(null);
