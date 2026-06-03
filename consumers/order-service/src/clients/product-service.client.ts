import axios, { AxiosInstance, AxiosError } from "axios";
import type { Product, ProductSummary, ApiError } from "../types";

/**
 * HTTP client for the product-service API.
 * This is the real client code — Pact wraps interactions
 * around these exact method calls to generate contracts.
 */
export class ProductServiceClient {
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

  /**
   * Fetch a single product by ID.
   * @throws {ApiError} when product is not found or service errors
   */
  async getProduct(productId: string): Promise<Product> {
    try {
      const response = await this.http.get<Product>(`/products/${productId}`);
      return response.data;
    } catch (err) {
      throw this.normalizeError(err);
    }
  }

  /**
   * Fetch all available products.
   */
  async listProducts(): Promise<ProductSummary[]> {
    try {
      const response = await this.http.get<{ products: ProductSummary[] }>("/products");
      return response.data.products;
    } catch (err) {
      throw this.normalizeError(err);
    }
  }

  /**
   * Check if a product is in stock and return current quantity.
   */
  async checkStock(productId: string): Promise<{ inStock: boolean; quantity: number }> {
    try {
      const response = await this.http.get<{ inStock: boolean; quantity: number }>(
        `/products/${productId}/stock`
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
