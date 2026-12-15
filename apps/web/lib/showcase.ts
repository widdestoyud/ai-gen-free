export type ShowcaseMediaType = "image" | "video";

export interface PublicShowcaseItem {
  id: string;
  title: string;
  author: string;
  mediaType: ShowcaseMediaType;
  modelId: string;
  prompt: string;
  aspectRatio: string;
  width: number;
  height: number;
  blurhash: string;
  thumbnailUrl: string;
  thumbnailBytes?: number;
  previewVideoUrl?: string | null;
  previewBytes?: number | null;
  estimatedSparks: number;
  sortOrder: number;
  createdAt: string;
}

export interface ShowcaseListResponse {
  items: PublicShowcaseItem[];
  total: number;
  hasMore: boolean;
}

export function formatCanonicalModelLabel(modelId: string): string {
  switch (modelId) {
    case "t2i-standard":
      return "Model Gambar Standar";
    case "i2i-standard":
      return "Model Gambar-ke-Gambar";
    case "video-standard":
      return "Model Video Standar";
    case "image-upscale":
      return "Model Resolusi Tinggi";
    case "image-inpaint":
      return "Model Edit Bagian";
    default:
      return modelId.replace(/-/g, " ").toUpperCase();
  }
}
