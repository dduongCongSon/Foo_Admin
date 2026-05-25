"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "./lib/api";

export default function Home() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Settings & Dev tools
  const [apiUrl, setApiUrl] = useState(process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api");
  const [googleClientId, setGoogleClientId] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [customJwt, setCustomJwt] = useState("");
  const [googleScriptLoaded, setGoogleScriptLoaded] = useState(false);

  // Sync settings with localStorage on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedUrl = localStorage.getItem("API_BASE_URL");
      const envUrl = process.env.NEXT_PUBLIC_API_URL;
      const isCustomized = localStorage.getItem("API_URL_CUSTOMIZED") === "true";

      // If envUrl is set, and either there is no stored URL or storedUrl doesn't match and was not manually customized,
      // force update API url to the env file one
      if (envUrl && (!storedUrl || (!isCustomized && storedUrl !== envUrl))) {
        setApiUrl(envUrl);
        api.defaults.baseURL = envUrl;
        localStorage.setItem("API_BASE_URL", envUrl);
      } else if (storedUrl) {
        setApiUrl(storedUrl);
        api.defaults.baseURL = storedUrl;
      }

      const storedClientId = localStorage.getItem("GOOGLE_CLIENT_ID");
      const envClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
      if (storedClientId) {
        setGoogleClientId(storedClientId);
      } else if (envClientId) {
        setGoogleClientId(envClientId);
      }
    }
  }, []);

  // Dynamically load Google Sign-In SDK
  useEffect(() => {
    if (typeof window === "undefined") return;

    // Check if script is already present
    if (document.getElementById("google-gsi-client")) {
      setGoogleScriptLoaded(true);
      return;
    }

    const script = document.createElement("script");
    script.id = "google-gsi-client";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      setGoogleScriptLoaded(true);
    };
    script.onerror = () => {
      console.error("Failed to load Google Identity Services SDK");
    };
    document.body.appendChild(script);

    return () => {
      const existingScript = document.getElementById("google-gsi-client");
      if (existingScript) {
        document.body.removeChild(existingScript);
      }
    };
  }, []);

  // Initialize and render Google button when SDK and Client ID are ready
  useEffect(() => {
    if (!googleScriptLoaded || !googleClientId) return;

    try {
      const win = window as any;
      if (win.google?.accounts?.id) {
        win.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: handleCredentialResponse,
        });

        win.google.accounts.id.renderButton(
          document.getElementById("google-signin-btn-container"),
          {
            theme: "outline",
            size: "large",
            width: 320,
            text: "continue_with",
            shape: "rectangular",
          }
        );
      }
    } catch (err) {
      console.error("Error rendering Google button:", err);
    }
  }, [googleScriptLoaded, googleClientId]);

  // Handle API config save
  const saveSettings = () => {
    localStorage.setItem("API_BASE_URL", apiUrl);
    localStorage.setItem("API_URL_CUSTOMIZED", "true");
    localStorage.setItem("GOOGLE_CLIENT_ID", googleClientId);
    api.defaults.baseURL = apiUrl;
    setShowSettings(false);
    setSuccess("Settings updated successfully!");
    setTimeout(() => setSuccess(null), 3000);
    // Reload button if settings changed
    if (googleScriptLoaded && googleClientId) {
      setTimeout(() => {
        try {
          const win = window as any;
          win.google?.accounts?.id?.initialize({
            client_id: googleClientId,
            callback: handleCredentialResponse,
          });
          win.google.accounts.id.renderButton(
            document.getElementById("google-signin-btn-container"),
            {
              theme: "outline",
              size: "large",
              width: 320,
              text: "continue_with",
              shape: "rectangular",
            }
          );
        } catch (e) {
          console.error(e);
        }
      }, 100);
    }
  };

  // Check user profile & isAdmin flag
  const checkAdminStatusAndRedirect = async (token: string) => {
    try {
      setLoading(true);
      setError(null);
      
      // Store token first to let axios interceptor use it
      localStorage.setItem("token", token);

      // Call GET /api/users/me
      const res = await api.get("/users/me");
      
      const user = res.data?.data;
      if (!user) {
        throw new Error("Invalid response envelope format.");
      }

      if (user.isAdmin) {
        setSuccess(`Logged in as admin: ${user.username || user.email}`);
        setTimeout(() => {
          router.push("/admin/item");
        }, 1000);
      } else {
        localStorage.removeItem("token");
        setError("Access denied: You are not authorized as an administrator.");
      }
    } catch (err: any) {
      localStorage.removeItem("token");
      console.error("Admin check failed:", err);
      const errMsg = err.response?.data?.message || err.message || "Failed to fetch user profile";
      setError(`Auth failed: ${errMsg}`);
    } finally {
      setLoading(false);
    }
  };

  // Google credential callback
  const handleCredentialResponse = async (response: any) => {
    const idToken = response.credential;
    if (!idToken) {
      setError("Failed to retrieve Google credentials.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Call POST /api/auth/oauth/google/callback
      const res = await api.post("/auth/oauth/google/callback", { idToken });
      const token = res.data?.data?.token;

      if (!token) {
        throw new Error("Token not found in response.");
      }

      // Check admin and redirect
      await checkAdminStatusAndRedirect(token);
    } catch (err: any) {
      console.error("Callback verification failed:", err);
      const errMsg = err.response?.data?.message || err.message || "OAuth callback failed";
      setError(`Google OAuth failed: ${errMsg}`);
      setLoading(false);
    }
  };

  // Manual token login (bypass / test option)
  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customJwt.trim()) return;
    await checkAdminStatusAndRedirect(customJwt.trim());
  };

  // Quick dev login mock bypass
  const handleDevBypass = async () => {
    try {
      setLoading(true);
      setError(null);

      // Send a dummy/dev token to callback to see if backend supports mock callback
      const res = await api.post("/auth/oauth/google/callback", {
        idToken: "mock_development_token",
      });
      const token = res.data?.data?.token;
      if (token) {
        await checkAdminStatusAndRedirect(token);
      } else {
        throw new Error("No token returned for dev login.");
      }
    } catch (err: any) {
      // Fallback: directly try a test token or alert user
      console.warn("Dev mock auth failed, trying fallback...", err);
      setError(
        `Mock auth request rejected by backend: ${
          err.response?.data?.message || err.message
        }. Use standard Google Sign-In or paste a valid JWT in Dev Settings.`
      );
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background font-sans antialiased selection:bg-primary selection:text-white">
      {/* Dynamic ambient glow backgrounds */}
      <div className="absolute inset-0 -z-10 h-full w-full bg-background animate-pulse duration-[10000ms]">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 -z-10 h-[380px] w-[380px] rounded-full bg-primary opacity-15 blur-[120px] sm:h-[450px] sm:w-[450px]"></div>
        <div className="absolute bottom-1/4 left-1/3 -z-10 h-[280px] w-[280px] rounded-full bg-amber-200 opacity-20 blur-[100px]"></div>
      </div>

      <div className="w-full max-w-md px-6 py-12">
        {/* Brand header */}
        <div className="flex flex-col items-center justify-center text-center">
          <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary shadow-xl shadow-primary/20 ring-1 ring-white/30">
            <svg
              className="h-7 w-7 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Console Login
          </h2>
          <p className="mt-3 text-sm text-muted-text font-medium">
            Sign in with an Admin account to manage items
          </p>
        </div>

        {/* Status display */}
        {error && (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 shadow-sm font-semibold">
            <div className="flex gap-2">
              <svg className="h-5 w-5 flex-shrink-0 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{error}</span>
            </div>
          </div>
        )}

        {success && (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 shadow-sm animate-pulse font-bold">
            <div className="flex gap-2">
              <svg className="h-5 w-5 flex-shrink-0 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{success}</span>
            </div>
          </div>
        )}

        {/* Login Card */}
        <div className="mt-10 rounded-2xl border border-card-border bg-card-bg/95 p-8 shadow-2xl">
          <div className="flex flex-col items-center justify-center">
            {/* Primary Google Login Button */}
            <div className="w-full flex flex-col items-center justify-center gap-3">
              {googleClientId && googleScriptLoaded ? (
                /* Google's official button rendered here */
                <div
                  id="google-signin-btn-container"
                  className="w-full max-w-[320px] min-h-[44px] flex justify-center"
                />
              ) : (
                /* Loading fallback state */
                <button
                  disabled
                  className="relative group w-full max-w-[320px] h-[48px] rounded-xl overflow-hidden flex items-center justify-center bg-white border border-card-border opacity-50 text-sm font-bold uppercase tracking-wider text-foreground cursor-not-allowed"
                >
                  <svg
                    className="h-6 w-6 mr-3 animate-pulse"
                    xmlns="http://www.w3.org/2000/svg"
                    preserveAspectRatio="xMidYMid"
                    viewBox="0 0 256 262"
                  >
                    <path
                      fill="#4285F4"
                      d="M255.878 133.451c0-10.734-.871-18.567-2.756-26.69H130.55v48.448h71.947c-1.45 12.04-9.283 30.172-26.69 42.356l-.244 1.622 38.755 30.023 2.685.268c24.659-22.774 38.875-56.282 38.875-96.027"
                    />
                    <path
                      fill="#34A853"
                      d="M130.55 261.1c35.248 0 64.839-11.605 86.453-31.622l-41.196-31.913c-11.024 7.688-25.82 13.055-45.257 13.055-34.523 0-63.824-22.773-74.269-54.25l-1.531.13-40.298 31.187-.527 1.465C35.393 231.798 79.49 261.1 130.55 261.1"
                    />
                    <path
                      fill="#FBBC05"
                      d="M56.281 156.37c-2.756-8.123-4.351-16.827-4.351-25.82 0-8.994 1.595-17.697 4.206-25.82l-.073-1.73L15.26 71.312l-1.335.635C5.077 89.644 0 109.517 0 130.55s5.077 40.905 13.925 58.602l42.356-32.782"
                    />
                    <path
                      fill="#EB4335"
                      d="M130.55 50.479c24.514 0 41.05 10.589 50.479 19.438l36.844-35.974C195.245 12.91 165.798 0 130.55 0 79.49 0 35.393 29.301 13.925 71.947l42.211 32.783c10.59-31.477 39.891-54.251 74.414-54.251"
                    />
                  </svg>
                  Loading Google Sign-in...
                </button>
              )}

              {loading && <p className="text-xs text-primary animate-pulse mt-2 font-bold">Authenticating...</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
