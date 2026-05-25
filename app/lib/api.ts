import axios from "axios";

// Default to localhost:3001/api if process.env.NEXT_PUBLIC_API_URL is not set
const API_BASE_URL = typeof window !== "undefined"
  ? (localStorage.getItem("API_BASE_URL") || process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api")
  : (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api");

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Automatically inject JWT token to headers if available in localStorage
api.interceptors.request.use(
  (config) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("token");
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);
