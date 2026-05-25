import { api } from "../lib/api";
import {
  ItemTemplate,
  CreateItemTemplateDto,
  UpdateItemTemplateDto,
  Rarity,
  User,
} from "../types/dto";

// Response wrapper helpers
interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

// Item Services
export const itemService = {
  getTemplates: async (limit: number = 100): Promise<ItemTemplate[]> => {
    const res = await api.get<ApiResponse<ItemTemplate[]>>("/items/templates", {
      params: { limit },
    });
    if (res.data?.success) {
      return res.data.data;
    }
    throw new Error(res.data?.message || "Failed to fetch items.");
  },

  createTemplate: async (dto: CreateItemTemplateDto): Promise<ItemTemplate> => {
    const res = await api.post<ApiResponse<ItemTemplate>>("/items/templates", dto);
    if (res.data?.success) {
      return res.data.data;
    }
    throw new Error(res.data?.message || "Failed to create item.");
  },

  updateTemplate: async (id: string, dto: UpdateItemTemplateDto): Promise<ItemTemplate> => {
    const res = await api.patch<ApiResponse<ItemTemplate>>(`/items/templates/${id}`, dto);
    if (res.data?.success) {
      return res.data.data;
    }
    throw new Error(res.data?.message || "Failed to update item.");
  },

  deleteTemplate: async (id: string): Promise<{ message?: string }> => {
    const res = await api.delete<ApiResponse<{ message?: string }>>(`/items/templates/${id}`);
    if (res.data?.success) {
      return res.data.data;
    }
    throw new Error(res.data?.message || "Failed to delete item.");
  },
};

// Catalog / Rarities Services
export const catalogService = {
  getRarities: async (): Promise<Rarity[]> => {
    const res = await api.get<ApiResponse<Rarity[]>>("/catalog/rarities");
    if (res.data?.success) {
      return res.data.data;
    }
    throw new Error(res.data?.message || "Failed to fetch rarities.");
  },

  createRarity: async (dto: {
    key: string;
    label: string;
    color: string;
    weight: number;
    order?: number;
  }): Promise<Rarity> => {
    const res = await api.post<ApiResponse<Rarity>>("/catalog/rarities", dto);
    if (res.data?.success) {
      return res.data.data;
    }
    throw new Error(res.data?.message || "Failed to create rarity.");
  },
};

// Auth / User Services
export const userService = {
  getCurrentUser: async (): Promise<User> => {
    const res = await api.get<ApiResponse<User>>("/users/me");
    if (res.data?.success) {
      return res.data.data;
    }
    throw new Error(res.data?.message || "Failed to fetch user profile.");
  },

  logout: async (): Promise<{ message?: string }> => {
    const res = await api.post<ApiResponse<{ message?: string }>>("/auth/logout");
    if (res.data?.success) {
      return res.data.data;
    }
    throw new Error(res.data?.message || "Failed to sign out.");
  },
};
