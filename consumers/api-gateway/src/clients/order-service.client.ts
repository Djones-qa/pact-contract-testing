import axios, { AxiosInstance, AxiosError } from "axios";

export interface Order {
  id: string;
  customerId: string;
  items: OrderItem[];
  status: string;
  totalAmount: number;
  currency: string;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface CreateOrderRequest {
  customerId: string;
  items: Array<{ productId: string; quantity: number }>;
}

export interface ApiError {
  code: string;
  message: string;
}

/**
 * HTTP client used by the API gateway to communicate with order-service.
 */
export class OrderServiceClient {
  private readonly http: AxiosInstance;

  constructor(baseUrl: string) {
    this.http = axios.create({
      baseURL: baseUrl,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      timeout: 5000,
    });
  }

  async getOrder(orderId: string): Promise<Order> {
    try {
      const response = await this.http.get<Order>(`/orders/${orderId}`);
      return response.data;
    } catch (err) {
      throw this.normalizeError(err);
    }
  }

  async createOrder(request: CreateOrderRequest): Promise<Order> {
    try {
      const response = await this.http.post<Order>("/orders", request);
      return response.data;
    } catch (err) {
      throw this.normalizeError(err);
    }
  }

  async listOrdersByCustomer(customerId: string): Promise<Order[]> {
    try {
      const response = await this.http.get<{ orders: Order[] }>(
        `/orders?customerId=${customerId}`
      );
      return response.data.orders;
    } catch (err) {
      throw this.normalizeError(err);
    }
  }

  async cancelOrder(orderId: string): Promise<Order> {
    try {
      const response = await this.http.post<Order>(`/orders/${orderId}/cancel`, {});
      return response.data;
    } catch (err) {
      throw this.normalizeError(err);
    }
  }

  private normalizeError(err: unknown): ApiError {
    if (err instanceof AxiosError && err.response) {
      return err.response.data as ApiError;
    }
    return {
      code: "UNKNOWN_ERROR",
      message: err instanceof Error ? err.message : "An unexpected error occurred",
    };
  }
}
