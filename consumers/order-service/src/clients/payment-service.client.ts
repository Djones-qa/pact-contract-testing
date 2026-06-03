import axios, { AxiosInstance, AxiosError } from "axios";
import type { PaymentRequest, PaymentResponse, ApiError } from "../types";

/**
 * HTTP client for the payment-service API.
 * The contract tests wrap this client to define
 * exactly what the order-service expects from payment-service.
 */
export class PaymentServiceClient {
  private readonly http: AxiosInstance;

  constructor(baseUrl: string) {
    this.http = axios.create({
      baseURL: baseUrl,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      timeout: 10000,
    });
  }

  /**
   * Initiate a payment for an order.
   * Returns the created payment record with its initial status.
   */
  async createPayment(request: PaymentRequest): Promise<PaymentResponse> {
    try {
      const response = await this.http.post<PaymentResponse>("/payments", request);
      return response.data;
    } catch (err) {
      throw this.normalizeError(err);
    }
  }

  /**
   * Retrieve the current status of a payment.
   */
  async getPaymentStatus(paymentId: string): Promise<PaymentResponse> {
    try {
      const response = await this.http.get<PaymentResponse>(`/payments/${paymentId}`);
      return response.data;
    } catch (err) {
      throw this.normalizeError(err);
    }
  }

  /**
   * Refund a previously captured payment.
   */
  async refundPayment(
    paymentId: string,
    reason: string
  ): Promise<PaymentResponse> {
    try {
      const response = await this.http.post<PaymentResponse>(
        `/payments/${paymentId}/refund`,
        { reason }
      );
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
