"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { userService, itemService, catalogService } from "../../services/apiServices";
import { ItemTemplate, Rarity, CreateItemTemplateDto, UpdateItemTemplateDto } from "../../types/dto";

export default function ItemAdminPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [adminUser, setAdminUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [showSidebar, setShowSidebar] = useState(false);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemTemplate | null>(null);
  const [deletingItem, setDeletingItem] = useState<ItemTemplate | null>(null);

  // Form states
  const [createForm, setCreateForm] = useState<CreateItemTemplateDto>({
    name: "",
    type: "potion",
    description: "",
    iconUrl: "",
    rarityKey: "",
    stackable: true,
  });

  const [editForm, setEditForm] = useState<UpdateItemTemplateDto>({
    name: "",
    description: "",
    iconUrl: "",
    rarityKey: "",
  });

  // Action feedback status
  const [opError, setOpError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Validate admin status on mount
  useEffect(() => {
    const verifyAdmin = async () => {
      try {
        setAuthLoading(true);
        const token = localStorage.getItem("token");
        if (!token) {
          router.push("/");
          return;
        }

        const user = await userService.getCurrentUser();

        if (!user || !user.isAdmin) {
          localStorage.removeItem("token");
          router.push("/");
          return;
        }

        setAdminUser(user);
      } catch (err: any) {
        console.error("Admin verification failed:", err);
        setAuthError(err.message || "Unauthorized access.");
        localStorage.removeItem("token");
        setTimeout(() => {
          router.push("/");
        }, 2000);
      } finally {
        setAuthLoading(false);
      }
    };

    verifyAdmin();
  }, [router]);

  // React Query: Fetch items list (staleTime 30s, auto-refetch enabled)
  const {
    data: items = [],
    isLoading: itemsLoading,
    refetch: refetchItems,
  } = useQuery({
    queryKey: ["itemTemplates"],
    queryFn: () => itemService.getTemplates(),
    enabled: !!adminUser, // Only fetch once verified
  });

  // React Query: Fetch rarities catalog
  const { data: rarities = [] } = useQuery({
    queryKey: ["rarities"],
    queryFn: () => catalogService.getRarities(),
    enabled: !!adminUser,
  });

  // React Query Mutations for auto-reload cache invalidation
  const createMutation = useMutation({
    mutationFn: (dto: CreateItemTemplateDto) => itemService.createTemplate(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itemTemplates"] });
      setShowCreateModal(false);
      triggerToast("Item created successfully!");
    },
    onError: (err: any) => {
      setOpError(err.message || "Failed to create item.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateItemTemplateDto }) =>
      itemService.updateTemplate(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itemTemplates"] });
      setEditingItem(null);
      triggerToast("Item updated successfully!");
    },
    onError: (err: any) => {
      setOpError(err.message || "Failed to update item.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => itemService.deleteTemplate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itemTemplates"] });
      setDeletingItem(null);
      triggerToast("Item deleted successfully!");
    },
    onError: (err: any) => {
      setOpError(err.message || "Failed to delete item.");
    },
  });

  // Seed default rarities mutation
  const seedRaritiesMutation = useMutation({
    mutationFn: async () => {
      const defaults = [
        { key: "common", label: "Common", color: "#9e9e9e", weight: 70, order: 1 },
        { key: "rare", label: "Rare", color: "#2196f3", weight: 20, order: 2 },
        { key: "epic", label: "Epic", color: "#9c27b0", weight: 8, order: 3 },
        { key: "legendary", label: "Legendary", color: "#ff9800", weight: 2, order: 4 },
      ];
      for (const rarity of defaults) {
        await catalogService.createRarity(rarity);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rarities"] });
      triggerToast("Successfully seeded rarities catalog!");
    },
    onError: (err: any) => {
      triggerToast(`Seeding failed: ${err.message}`);
    },
  });

  // Logout handler
  const handleLogout = async () => {
    try {
      await userService.logout();
    } catch (err) {
      console.warn("Server logout request failed", err);
    } finally {
      localStorage.removeItem("token");
      router.push("/");
    }
  };

  // Toast notifier helper
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  // Submit handlers
  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setOpError(null);
    createMutation.mutate({
      ...createForm,
      name: createForm.name.trim(),
      description: createForm.description?.trim() || undefined,
      iconUrl: createForm.iconUrl?.trim() || undefined,
      stackable: createForm.type !== "skillCard",
    });
  };

  const handleOpenEdit = (item: ItemTemplate) => {
    setEditingItem(item);
    setEditForm({
      name: item.name,
      description: item.description || "",
      iconUrl: item.iconUrl || "",
      rarityKey: item.rarityKey,
    });
    setOpError(null);
  };

  const handleUpdateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setOpError(null);
    updateMutation.mutate({
      id: editingItem._id,
      dto: {
        name: editForm.name.trim(),
        description: editForm.description?.trim() || "",
        iconUrl: editForm.iconUrl?.trim() || "",
        rarityKey: editForm.rarityKey,
      },
    });
  };

  const handleDeleteSubmit = () => {
    if (!deletingItem) return;
    setOpError(null);
    deleteMutation.mutate(deletingItem._id);
  };

  const filteredItems = activeFilter === "all"
    ? items
    : items.filter((item) => item.rarityKey === activeFilter);

  // Loading Screen
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background-start to-background-end text-foreground">
        <div className="text-center">
          <div className="mb-4 h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto"></div>
          <p className="text-sm font-bold tracking-wider text-muted-text uppercase">VERIFYING ADMIN STATUS...</p>
        </div>
      </div>
    );
  }

  // Auth Error Screen
  if (authError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background-start to-background-end text-foreground">
        <div className="w-full max-w-sm rounded-2xl border border-red-200 bg-red-50/80 p-8 text-center backdrop-blur-md shadow-lg">
          <svg className="mx-auto h-12 w-12 text-red-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <h3 className="text-lg font-bold text-red-800">Authentication Failed</h3>
          <p className="mt-2 text-xs text-red-700 font-semibold">{authError}</p>
          <p className="mt-4 text-xs text-muted-text">Redirecting to login...</p>
        </div>
      </div>
    );
  }

  const opLoading = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background-start to-background-end font-sans text-foreground">
      {/* Top Navbar */}
      <nav className="border-b border-card-border/80 bg-card-bg/85 backdrop-blur-md sticky top-0 z-10 shadow-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowSidebar(true)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-secondary-border bg-secondary/80 text-muted-text hover:text-primary hover:bg-secondary transition-all cursor-pointer shadow-sm mr-1"
                title="Open Navigation"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-md">
                <svg className="h-5 w-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                </svg>
              </div>
              <span className="font-extrabold tracking-tight text-foreground">Foo Admin Console</span>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-bold text-foreground">{adminUser?.username || "Admin"}</p>
                <p className="text-[11px] text-muted-text font-mono">{adminUser?.email}</p>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 rounded-xl border border-secondary-border bg-secondary/80 py-1.5 px-3.5 text-xs font-bold text-foreground hover:bg-card-border/40 hover:text-primary transition-all cursor-pointer shadow-sm"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* SIDEBAR DRAWER */}
      {showSidebar && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs animate-fadeIn"
            onClick={() => setShowSidebar(false)}
          />

          {/* Drawer Container */}
          <aside className="fixed inset-y-0 left-0 z-50 w-72 bg-card-bg border-r border-card-border shadow-2xl p-6 flex flex-col justify-between animate-slideInLeft">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between border-b border-card-border pb-4 mb-6">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white shadow-md">
                    <svg className="h-4.5 w-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    </svg>
                  </div>
                  <span className="font-extrabold tracking-tight text-foreground text-sm">Console Navigation</span>
                </div>
                <button
                  onClick={() => setShowSidebar(false)}
                  className="rounded-lg text-muted-text hover:text-primary transition-all p-1 cursor-pointer"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Navigation Links */}
              <nav className="space-y-2">
                {/* Items (Active) */}
                <a
                  href="/admin/item"
                  className="flex items-center justify-between rounded-xl bg-secondary/80 border border-secondary-border/65 py-2.5 px-4 text-xs font-bold text-primary transition-all shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <svg className="h-4.5 w-4.5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                    <span>Items</span>
                  </div>
                  <span className="inline-flex items-center rounded bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold text-primary border border-primary/20">
                    Active
                  </span>
                </a>

                {/* Rarities (Disabled) */}
                <div
                  className="flex items-center justify-between rounded-xl py-2.5 px-4 text-xs font-bold text-muted-text/80 cursor-not-allowed border border-transparent hover:bg-secondary/40"
                  title="Coming Soon"
                >
                  <div className="flex items-center gap-3">
                    <svg className="h-4.5 w-4.5 text-muted-text/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.9 1.5-.9 1.8 0l1.518 4.674a1 1 0 00.95.69h4.907c.961 0 1.36 1.25.588 1.81l-3.97 2.883a1 1 0 00-.364 1.118l1.518 4.674c.3.9-.755 1.688-1.538 1.118l-3.971-2.883a1 1 0 00-1.18 0l-3.97 2.883c-.783.57-1.838-.218-1.538-1.118l1.518-4.674a1 1 0 00-.364-1.118L2.98 11.107c-.773-.56-.375-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                    </svg>
                    <span>Rarity Catalog</span>
                  </div>
                  <span className="inline-flex items-center rounded bg-secondary-border/20 px-1.5 py-0.5 text-[9px] font-bold text-muted-text/70 border border-secondary-border/40">
                    Soon
                  </span>
                </div>

                {/* Gacha Pools (Disabled) */}
                <div
                  className="flex items-center justify-between rounded-xl py-2.5 px-4 text-xs font-bold text-muted-text/80 cursor-not-allowed border border-transparent hover:bg-secondary/40"
                  title="Coming Soon"
                >
                  <div className="flex items-center gap-3">
                    <svg className="h-4.5 w-4.5 text-muted-text/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
                    </svg>
                    <span>Gacha Pools</span>
                  </div>
                  <span className="inline-flex items-center rounded bg-secondary-border/20 px-1.5 py-0.5 text-[9px] font-bold text-muted-text/70 border border-secondary-border/40">
                    Soon
                  </span>
                </div>

                {/* Seeds (Disabled) */}
                <div
                  className="flex items-center justify-between rounded-xl py-2.5 px-4 text-xs font-bold text-muted-text/80 cursor-not-allowed border border-transparent hover:bg-secondary/40"
                  title="Coming Soon"
                >
                  <div className="flex items-center gap-3">
                    <svg className="h-4.5 w-4.5 text-muted-text/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l-.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z" />
                    </svg>
                    <span>Seeds</span>
                  </div>
                  <span className="inline-flex items-center rounded bg-secondary-border/20 px-1.5 py-0.5 text-[9px] font-bold text-muted-text/70 border border-secondary-border/40">
                    Soon
                  </span>
                </div>

                {/* Skill Cards (Disabled) */}
                <div
                  className="flex items-center justify-between rounded-xl py-2.5 px-4 text-xs font-bold text-muted-text/80 cursor-not-allowed border border-transparent hover:bg-secondary/40"
                  title="Coming Soon"
                >
                  <div className="flex items-center gap-3">
                    <svg className="h-4.5 w-4.5 text-muted-text/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                    </svg>
                    <span>Skill Cards</span>
                  </div>
                  <span className="inline-flex items-center rounded bg-secondary-border/20 px-1.5 py-0.5 text-[9px] font-bold text-muted-text/70 border border-secondary-border/40">
                    Soon
                  </span>
                </div>
              </nav>
            </div>

            {/* User Profile Card Footer */}
            <div className="border-t border-card-border pt-4">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white font-bold text-sm shadow-md">
                  {adminUser?.username?.substring(0, 2).toUpperCase() || "AD"}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-foreground truncate">{adminUser?.username || "Admin User"}</p>
                  <p className="text-[10px] text-muted-text font-mono truncate">{adminUser?.email}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-secondary-border bg-secondary py-2 px-4 text-xs font-bold text-foreground hover:text-primary transition-all cursor-pointer shadow-sm"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Sign Out
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Main Container */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-emerald-200 bg-emerald-50/90 px-5 py-3 text-sm font-bold text-emerald-800 backdrop-blur-md shadow-xl animate-bounce">
            <div className="flex items-center gap-2">
              <svg className="h-5 w-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4" />
              </svg>
              {toastMessage}
            </div>
          </div>
        )}

        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-card-border pb-6 mb-8 gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-extrabold leading-7 text-foreground sm:truncate sm:text-3xl tracking-tight">
              Items
            </h2>
            <p className="mt-1 text-sm text-muted-text font-medium">
              Manage and view seed, potion, box, and skill card catalogs
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => refetchItems()}
              className="flex items-center justify-center p-2.5 rounded-xl border border-secondary-border bg-card-bg text-muted-text hover:bg-secondary hover:text-primary transition-all cursor-pointer shadow-sm"
              title="Refresh items"
            >
              <svg className={`h-5 w-5 ${itemsLoading ? "animate-spin text-primary" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 8H18.2" />
              </svg>
            </button>
            <button
              onClick={() => {
                setOpError(null);
                setCreateForm({
                  name: "",
                  type: "potion",
                  description: "",
                  iconUrl: "",
                  rarityKey: rarities[0]?.key || "common",
                  stackable: true,
                });
                setShowCreateModal(true);
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-primary/20 hover:bg-primary-hover active:scale-[0.98] transition-all cursor-pointer"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Create Item
            </button>
          </div>
        </div>

        {/* Rarities Warning Banner */}
        {rarities.length === 0 && (
          <div className="mb-8 rounded-xl border border-amber-200 bg-amber-50/85 p-5 text-sm text-amber-800 backdrop-blur-md shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3">
                <svg className="h-6 w-6 flex-shrink-0 text-amber-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div>
                  <h4 className="font-bold text-amber-900">Database Catalog Empty (No Rarities)</h4>
                  <p className="text-xs text-amber-800/90 mt-1 font-medium">
                    There are no rarities defined in the catalog database yet. The API requires a valid, pre-existing <code className="text-amber-900 bg-amber-100 font-mono px-1 rounded">rarityKey</code> to create items.
                  </p>
                </div>
              </div>
              <button
                onClick={() => seedRaritiesMutation.mutate()}
                disabled={seedRaritiesMutation.isPending}
                className="flex-shrink-0 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold uppercase text-white hover:bg-amber-700 disabled:opacity-50 transition-all cursor-pointer shadow-md shadow-amber-600/10 animate-pulse"
              >
                {seedRaritiesMutation.isPending ? "Seeding..." : "Quick Seed Default Rarities"}
              </button>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap gap-2 mb-6">
          <button
            onClick={() => setActiveFilter("all")}
            className={`rounded-xl py-1.5 px-4 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-sm ${
              activeFilter === "all"
                ? "bg-primary text-white shadow-md shadow-primary/20"
                : "bg-card-bg text-muted-text border border-card-border hover:bg-secondary hover:text-foreground"
            }`}
          >
            Show All
          </button>
          {rarities.map((r) => (
            <button
              key={r.key}
              onClick={() => setActiveFilter(r.key)}
              className={`rounded-xl py-1.5 px-4 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-sm ${
                activeFilter === r.key
                  ? "bg-primary text-white shadow-md shadow-primary/20"
                  : "bg-card-bg text-muted-text border border-card-border hover:bg-secondary hover:text-foreground"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Content Table / Cards */}
        <div className="overflow-hidden rounded-2xl border border-card-border bg-card-bg/70 backdrop-blur-md shadow-md">
          {itemsLoading ? (
            <div className="py-24 text-center">
              <div className="mb-4 h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto"></div>
              <p className="text-xs font-bold text-muted-text uppercase tracking-widest animate-pulse">Loading items...</p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-20 text-center text-muted-text">
              <svg className="mx-auto h-12 w-12 text-secondary-border mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
              <h3 className="font-bold text-foreground">No Items Found</h3>
              <p className="text-xs mt-1">Configure your API URL or check database seeds if empty</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-card-border/60 text-left text-sm">
                <thead className="bg-secondary/45 text-xs font-bold uppercase tracking-wider text-foreground/80">
                  <tr>
                    <th className="px-6 py-4">Item Details</th>
                    <th className="px-6 py-4">Type</th>
                    <th className="px-6 py-4">Rarity Key</th>
                    <th className="px-6 py-4">Stackable</th>
                    <th className="px-6 py-4">Created At</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-card-border/40 bg-transparent">
                  {filteredItems.map((item) => (
                    <tr key={item._id} className="hover:bg-secondary/25 transition-colors">
                      {/* Name & Desc */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-secondary border border-secondary-border text-lg shadow-sm">
                            {item.iconUrl ? (
                              <img src={item.iconUrl} alt={item.name} className="h-6 w-6 object-contain" />
                            ) : item.type === "seed" ? (
                              "🌱"
                            ) : item.type === "potion" ? (
                              "🧪"
                            ) : item.type === "box" ? (
                              "📦"
                            ) : (
                              "🃏"
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-foreground">{item.name}</p>
                            <p className="text-xs text-muted-text max-w-sm truncate" title={item.description}>
                              {item.description || "No description provided"}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Type Badge */}
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide border ${item.type === "seed"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200/55"
                          : item.type === "potion"
                            ? "bg-sky-50 text-sky-700 border-sky-200/55"
                            : item.type === "box"
                              ? "bg-amber-50 text-amber-700 border-amber-200/55"
                              : "bg-purple-50 text-purple-700 border-purple-200/55"
                          }`}>
                          {item.type}
                        </span>
                      </td>

                      {/* Rarity */}
                      <td className="px-6 py-4">
                        <span className="font-mono text-xs uppercase text-muted-text bg-secondary border border-secondary-border py-1 px-2.5 rounded-lg font-bold">
                          {item.rarityKey}
                        </span>
                      </td>

                      {/* Stackable */}
                      <td className="px-6 py-4">
                        <span className={`font-bold ${item.stackable ? "text-emerald-600" : "text-muted-text/80"}`}>
                          {item.stackable ? "Yes" : "No"}
                        </span>
                      </td>

                      {/* Date */}
                      <td className="px-6 py-4 text-xs font-semibold text-muted-text">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenEdit(item)}
                            className="rounded-lg bg-card-bg p-2 text-muted-text hover:bg-secondary hover:text-primary transition-all cursor-pointer border border-secondary-border shadow-sm"
                            title="Edit Item"
                          >
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => {
                              setOpError(null);
                              setDeletingItem(item);
                            }}
                            className="rounded-lg bg-red-50 p-2 text-red-600 hover:bg-red-100 hover:text-red-700 transition-all cursor-pointer border border-red-200 shadow-sm"
                            title="Delete Item"
                          >
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* CREATE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg rounded-2xl border border-card-border bg-card-bg p-8 shadow-2xl animate-scaleUp">
            <div className="flex items-center justify-between border-b border-card-border pb-4 mb-6">
              <h3 className="text-xl font-bold text-foreground">Create Item</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg text-muted-text hover:text-primary transition-all cursor-pointer"
              >
                <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {opError && (
              <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-600 font-bold shadow-sm">
                {opError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-muted-text uppercase tracking-wider mb-2">
                  Item Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="w-full rounded-xl border border-secondary-border bg-secondary px-4 py-2 text-sm text-foreground focus:border-primary focus:bg-white focus:outline-none transition-all shadow-inner"
                  placeholder="e.g. Health Potion"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-muted-text uppercase tracking-wider mb-2">
                    Item Type
                  </label>
                  <select
                    value={createForm.type}
                    onChange={(e) => setCreateForm({ ...createForm, type: e.target.value as any })}
                    className="w-full rounded-xl border border-secondary-border bg-secondary px-4 py-2 text-sm text-foreground focus:border-primary focus:bg-white focus:outline-none transition-all cursor-pointer shadow-inner"
                  >
                    <option value="potion">Potion</option>
                    <option value="box">Box</option>
                    <option value="seed">Seed</option>
                    <option value="skillCard">Skill Card</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-muted-text uppercase tracking-wider mb-2">
                    Rarity Key
                  </label>
                  <select
                    value={createForm.rarityKey}
                    onChange={(e) => setCreateForm({ ...createForm, rarityKey: e.target.value })}
                    className="w-full rounded-xl border border-secondary-border bg-secondary px-4 py-2 text-sm text-foreground focus:border-primary focus:bg-white focus:outline-none transition-all cursor-pointer shadow-inner"
                  >
                    {rarities.map((r) => (
                      <option key={r._id} value={r.key}>
                        {r.label} ({r.key})
                      </option>
                    ))}
                    {rarities.length === 0 && <option value="common">Common (Fallback)</option>}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-muted-text uppercase tracking-wider mb-2">
                  Icon URL
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={createForm.iconUrl}
                  onChange={(e) => setCreateForm({ ...createForm, iconUrl: e.target.value })}
                  className="w-full rounded-xl border border-secondary-border bg-secondary px-4 py-2 text-sm text-foreground focus:border-primary focus:bg-white focus:outline-none transition-all shadow-inner"
                  placeholder="https://example.com/icon.png (Optional)"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-muted-text uppercase tracking-wider mb-2">
                  Description
                </label>
                <textarea
                  maxLength={2000}
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  rows={3}
                  className="w-full rounded-xl border border-secondary-border bg-secondary px-4 py-2 text-sm text-foreground focus:border-primary focus:bg-white focus:outline-none transition-all resize-none shadow-inner"
                  placeholder="Describe what the item does (Optional)"
                />
              </div>

              <div className="flex gap-3 justify-end pt-4 border-t border-card-border mt-6">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-secondary-border bg-secondary py-2 px-4 text-xs font-bold text-muted-text hover:text-foreground transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={opLoading}
                  className="rounded-xl bg-primary px-5 py-2 text-xs font-bold uppercase text-white hover:bg-primary-hover disabled:opacity-50 transition-all cursor-pointer shadow-md shadow-primary/25"
                >
                  {opLoading ? "Creating..." : "Save Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg rounded-2xl border border-card-border bg-card-bg p-8 shadow-2xl animate-scaleUp">
            <div className="flex items-center justify-between border-b border-card-border pb-4 mb-6">
              <h3 className="text-xl font-bold text-foreground">Edit Item</h3>
              <button
                onClick={() => setEditingItem(null)}
                className="rounded-lg text-muted-text hover:text-primary transition-all cursor-pointer"
              >
                <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {opError && (
              <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-600 font-bold shadow-sm">
                {opError}
              </div>
            )}

            <form onSubmit={handleUpdateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-muted-text uppercase tracking-wider mb-2">
                  Item Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full rounded-xl border border-secondary-border bg-secondary px-4 py-2 text-sm text-foreground focus:border-primary focus:bg-white focus:outline-none transition-all shadow-inner"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-muted-text uppercase tracking-wider mb-2">
                    Item Type (Immutable)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={editingItem.type.toUpperCase()}
                    className="w-full rounded-xl border border-secondary-border bg-secondary/50 px-4 py-2 text-sm text-muted-text/75 focus:outline-none cursor-not-allowed shadow-inner"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-muted-text uppercase tracking-wider mb-2">
                    Rarity Key
                  </label>
                  <select
                    value={editForm.rarityKey}
                    onChange={(e) => setEditForm({ ...editForm, rarityKey: e.target.value })}
                    className="w-full rounded-xl border border-secondary-border bg-secondary px-4 py-2 text-sm text-foreground focus:border-primary focus:bg-white focus:outline-none transition-all cursor-pointer shadow-inner"
                  >
                    {rarities.map((r) => (
                      <option key={r._id} value={r.key}>
                        {r.label} ({r.key})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-muted-text uppercase tracking-wider mb-2">
                  Icon URL
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={editForm.iconUrl ?? ""}
                  onChange={(e) => setEditForm({ ...editForm, iconUrl: e.target.value })}
                  className="w-full rounded-xl border border-secondary-border bg-secondary px-4 py-2 text-sm text-foreground focus:border-primary focus:bg-white focus:outline-none transition-all shadow-inner"
                  placeholder="https://example.com/icon.png"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-muted-text uppercase tracking-wider mb-2">
                  Description
                </label>
                <textarea
                  maxLength={2000}
                  value={editForm.description ?? ""}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  rows={3}
                  className="w-full rounded-xl border border-secondary-border bg-secondary px-4 py-2 text-sm text-foreground focus:border-primary focus:bg-white focus:outline-none transition-all resize-none shadow-inner"
                  placeholder="Describe what the item does"
                />
              </div>

              <div className="flex gap-3 justify-end pt-4 border-t border-card-border mt-6">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-xl border border-secondary-border bg-secondary py-2 px-4 text-xs font-bold text-muted-text hover:text-foreground transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={opLoading}
                  className="rounded-xl bg-primary px-5 py-2 text-xs font-bold uppercase text-white hover:bg-primary-hover disabled:opacity-50 transition-all cursor-pointer shadow-md shadow-primary/25"
                >
                  {opLoading ? "Updating..." : "Update Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE DIALOG */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md rounded-2xl border border-card-border bg-card-bg p-6 shadow-2xl text-center animate-scaleUp">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 border border-red-200 mb-4 text-red-600">
              <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-foreground">Delete Item</h3>
            <p className="mt-2 text-sm text-muted-text">
              Are you sure you want to delete <span className="font-bold text-foreground">"{deletingItem.name}"</span>?
              This action cannot be undone and may affect active players.
            </p>

            {opError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600 font-bold shadow-sm animate-shake">
                {opError}
              </div>
            )}

            <div className="flex gap-3 justify-center mt-6">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="rounded-xl border border-secondary-border bg-secondary py-2 px-4 text-xs font-bold text-muted-text hover:text-foreground transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteSubmit}
                disabled={opLoading}
                className="rounded-xl bg-red-600 px-5 py-2 text-xs font-bold uppercase text-white hover:bg-red-500 disabled:opacity-50 transition-all cursor-pointer shadow-md shadow-red-500/20"
              >
                {opLoading ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}