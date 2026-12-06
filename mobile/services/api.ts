import AsyncStorage from "@react-native-async-storage/async-storage";
import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

const BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

const SENSITIVE_KEYS = new Set(["password", "token", "refreshtoken", "authorization", "accesstoken"]);

function sanitizeForLog(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeForLog);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? "[REDACTED]" : sanitizeForLog(val);
    }
    return out;
  }
  return value;
}

function logApi(message: string, payload?: Record<string, unknown>) {
  console.log(`[API] ${message}`, payload ?? "");
}

// ---------- Request Interceptor ----------
api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await AsyncStorage.getItem("accessToken");
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  logApi("REQUEST", {
    method: config.method?.toUpperCase(),
    baseURL: config.baseURL,
    url: config.url,
    params: sanitizeForLog(config.params),
    data: sanitizeForLog(config.data),
    hasAuth: Boolean(token),
  });
  return config;
});

// ---------- Response Interceptor — JWT Refresh ----------
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null = null) {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(token);
  });
  failedQueue = [];
}

api.interceptors.response.use(
  (response) => {
    logApi("RESPONSE", {
      status: response.status,
      method: response.config.method?.toUpperCase(),
      url: response.config.url,
      data: sanitizeForLog(response.data),
    });
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    logApi("ERROR", {
      status: error.response?.status,
      method: originalRequest?.method?.toUpperCase(),
      url: originalRequest?.url,
      message: error.message,
      responseData: sanitizeForLog(error.response?.data),
    });

    if (error.response?.status !== 401 || originalRequest._retry) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((token) => {
        originalRequest.headers.Authorization = `Bearer ${token}`;
        return api(originalRequest);
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const refreshToken = await AsyncStorage.getItem("refreshToken");
      if (!refreshToken) throw new Error("No refresh token");

      logApi("REFRESH_REQUEST", { url: `${BASE_URL}/auth/refresh` });
      const { data } = await axios.post(`${BASE_URL}/auth/refresh`, {
        refreshToken,
      });
      const { accessToken, refreshToken: newRefreshToken } = data;

      await AsyncStorage.multiSet([
        ["accessToken", accessToken],
        ["refreshToken", newRefreshToken],
      ]);

      // zustand store'u da güncelle (dinamik import — circular dep önlemi)
      const { useAuthStore } = await import("@/stores/auth.store");
      useAuthStore.getState().setTokens(accessToken, newRefreshToken);

      api.defaults.headers.common.Authorization = `Bearer ${accessToken}`;
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;

      processQueue(null, accessToken);
      logApi("REFRESH_SUCCESS");
      return api(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError, null);
      logApi("REFRESH_FAILED", {
        message: refreshError instanceof Error ? refreshError.message : "Unknown refresh error",
      });

      await AsyncStorage.multiRemove(["accessToken", "refreshToken"]);
      const { useAuthStore } = await import("@/stores/auth.store");
      useAuthStore.getState().logout();

      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);

export default api;
