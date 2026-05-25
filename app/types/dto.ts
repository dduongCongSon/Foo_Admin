// Item DTOs
export interface ItemTemplate {
  _id: string;
  type: "potion" | "box" | "seed" | "skillCard";
  name: string;
  description?: string;
  iconUrl?: string;
  stackable: boolean;
  rarityKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateItemTemplateDto {
  type: "potion" | "box" | "seed" | "skillCard";
  name: string;
  description?: string;
  iconUrl?: string;
  stackable: boolean;
  rarityKey: string;
}

export interface UpdateItemTemplateDto {
  name: string;
  description?: string | null;
  iconUrl?: string | null;
  rarityKey: string;
}

// Rarity DTOs
export interface Rarity {
  _id: string;
  key: string;
  label: string;
  color: string;
  weight: number;
  order: number;
  createdAt: string;
  updatedAt: string;
}

// User Profile / Auth DTOs
export interface User {
  email: string;
  username: string;
  authProviders: ("google")[];
  inventory: {
    stackables: { itemTemplateId: string; qty: number }[];
    instances: {
      instanceId: string;
      itemTemplateId: string;
      rolledAttributes: Record<string, unknown>;
      obtainedAt: string;
    }[];
  };
  currencies: {
    humNotes: number;
    rainbowNotes: number;
  };
  isAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}
