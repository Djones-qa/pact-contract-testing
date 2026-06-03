/**
 * Shared domain types used by the order-service consumer
 * and referenced in contract definitions.
 */

export interface Product {
  id: string;
  name: string;
  price: number;
  currency: string;
  inStock: boolean;
  stockQuantity: number;
}

export interface ProductSummary {
  id: string;
  name: string;
  price: number;
  currency: string;
  inStock: boolean;
}

export interface PaymentRequest {
  orderId: string;
  customerId: string;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
}

export interface PaymentMethod {
  type: "card" | "bank_transfer" | "wallet";
  token: string;
}

export interface PaymentResponse {
  paymentId: string;
  orderId: string;
  status: PaymentStatus;
  amount: number;
  currency: string;
  processedAt: string;
}

export type PaymentStatus = "pending" | "authorized" | "captured" | "failed" | "refunded";

export interface Order {
  id: string;
  customerId: string;
  items: OrderItem[];
  status: OrderStatus;
  totalAmount: number;
  currency: string;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}
