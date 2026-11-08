"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { requestJson } from "@/lib/api";
import type { PublicShowcaseItem, ShowcaseListResponse } from "@/lib/showcase";

export type ShowcaseFilterTag = "all" | "image" | "video";

const INITIAL_FALLBACK_SHOWCASE_ITEMS: PublicShowcaseItem[] = [
  {
    id: "1",
    mediaType: "image",
    title: "Punk Rebel by Nature",
    author: "Satulabs Studio",
    modelId: "t2i-standard",
    aspectRatio: "3:2",
    width: 768,
    height: 512,
    blurhash: "U8C?X;~q00_300?b00?b00%M00_300%M00_3",
    thumbnailUrl: "/lumina/lumina-punk.avif",
    prompt: "Punk Rebel by Nature magazine cover, high fashion editorial, cool lighting, grain texture",
    estimatedSparks: 10,
    sortOrder: 1,
    createdAt: new Date().toISOString(),
  },
  {
    id: "2",
    mediaType: "image",
    title: "Cheers Champagne Celebration",
    author: "Satulabs Studio",
    modelId: "t2i-standard",
    aspectRatio: "3:2",
    width: 768,
    height: 512,
    blurhash: "UAC?X;~q00_300?b00?b00%M00_300%M00_3",
    thumbnailUrl: "/lumina/lumina-cheers.avif",
    prompt: "Celebration cheers with champagne glasses, outdoor sunlight, luxury aesthetic, ultra high resolution",
    estimatedSparks: 10,
    sortOrder: 2,
    createdAt: new Date().toISOString(),
  },
  {
    id: "3",
    mediaType: "image",
    title: "Cute Teddy Bear in Garden",
    author: "Satulabs Studio",
    modelId: "t2i-standard",
    aspectRatio: "3:2",
    width: 768,
    height: 512,
    blurhash: "UCC?X;~q00_300?b00?b00%M00_300%M00_3",
    thumbnailUrl: "/lumina/lumina-bear.avif",
    prompt: "Adorable plush teddy bear sitting in sunny flower meadow, soft natural lighting, shallow depth of field",
    estimatedSparks: 10,
    sortOrder: 3,
    createdAt: new Date().toISOString(),
  },
  {
    id: "4",
    mediaType: "image",
    title: "Steamed Fish Gourmet Platter",
    author: "Satulabs Studio",
    modelId: "t2i-standard",
    aspectRatio: "3:2",
    width: 768,
    height: 512,
    blurhash: "UDC?X;~q00_300?b00?b00%M00_300%M00_3",
    thumbnailUrl: "/lumina/lumina-fish.avif",
    prompt: "Gourmet steamed fish with chili herbs on ceramic plate, cinematic commercial culinary photo 8K",
    estimatedSparks: 10,
    sortOrder: 4,
    createdAt: new Date().toISOString(),
  },
  {
    id: "5",
    mediaType: "image",
    title: "Focus Mind Over Matter",
    author: "Satulabs Studio",
    modelId: "t2i-standard",
    aspectRatio: "3:2",
    width: 768,
    height: 512,
    blurhash: "UEC?X;~q00_300?b00?b00%M00_300%M00_3",
    thumbnailUrl: "/lumina/lumina-focus.avif",
    prompt: "Editorial magazine cover 'FOCUS', handsome male model with headphones, bold typography, studio portrait",
    estimatedSparks: 10,
    sortOrder: 5,
    createdAt: new Date().toISOString(),
  },
  {
    id: "6",
    mediaType: "image",
    title: "The Lily Boat Fantasy",
    author: "Satulabs Studio",
    modelId: "t2i-standard",
    aspectRatio: "3:2",
    width: 768,
    height: 512,
    blurhash: "UFC?X;~q00_300?b00?b00%M00_300%M00_3",
    thumbnailUrl: "/lumina/lumina-lilyboat.avif",
    prompt: "Vintage fairytale girl in a floral wooden boat surrounded by water lilies, pastel oil painting vibe",
    estimatedSparks: 10,
    sortOrder: 6,
    createdAt: new Date().toISOString(),
  },
  {
    id: "7",
    mediaType: "image",
    title: "Minimalist Geometric Fish Art",
    author: "Satulabs Studio",
    modelId: "t2i-standard",
    aspectRatio: "3:2",
    width: 768,
    height: 512,
    blurhash: "UGC?X;~q00_300?b00?b00%M00_300%M00_3",
    thumbnailUrl: "/lumina/lumina-fishart.avif",
    prompt: "Japanese minimalist graphic art poster of a fish, earth tones, textured paper, modern exhibition design",
    estimatedSparks: 10,
    sortOrder: 7,
    createdAt: new Date().toISOString(),
  },
  {
    id: "8",
    mediaType: "image",
    title: "Red Overlay Geek Fashion",
    author: "Satulabs Studio",
    modelId: "t2i-standard",
    aspectRatio: "3:2",
    width: 768,
    height: 512,
    blurhash: "UHC?X;~q00_300?b00?b00%M00_300%M00_3",
    thumbnailUrl: "/lumina/lumina-redoverlay.avif",
    prompt: "Futuristic cyberpunk fashion with red sunglasses and cyber typography, avant-garde editorial",
    estimatedSparks: 10,
    sortOrder: 8,
    createdAt: new Date().toISOString(),
  },
];

export function useShowcase() {
  const [activeFilter, setActiveFilter] = useState<ShowcaseFilterTag>("all");
  const [items, setItems] = useState<PublicShowcaseItem[]>(INITIAL_FALLBACK_SHOWCASE_ITEMS);
  const [total, setTotal] = useState(INITIAL_FALLBACK_SHOWCASE_ITEMS.length);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [inspectorItem, setInspectorItem] = useState<PublicShowcaseItem | null>(null);

  const fetchIdRef = useRef(0);

  const fetchItems = useCallback(async (filter: ShowcaseFilterTag, offset: number, isAppend: boolean) => {
    const currentFetchId = ++fetchIdRef.current;
    if (isAppend) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      const typeParam = filter === "all" ? "" : `&type=${filter}`;
      const url = `/api/catalog/showcase?limit=8&offset=${offset}${typeParam}`;
      const res = await requestJson<ShowcaseListResponse>(url);

      if (currentFetchId !== fetchIdRef.current) return;

      if (res.ok && res.data) {
        const fetchedItems = res.data.items || [];
        setTotal(res.data.total ?? fetchedItems.length);
        setHasMore(Boolean(res.data.hasMore));

        if (isAppend) {
          setItems((prev) => [...prev, ...fetchedItems]);
        } else {
          setItems(fetchedItems.length > 0 ? fetchedItems : INITIAL_FALLBACK_SHOWCASE_ITEMS);
        }
      }
    } catch {
      // Graceful fallback to initial items
    } finally {
      if (currentFetchId === fetchIdRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchItems(activeFilter, 0, false);
  }, [activeFilter, fetchItems]);

  const handleFilterChange = useCallback((filter: ShowcaseFilterTag) => {
    setActiveFilter(filter);
  }, []);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    fetchItems(activeFilter, items.length, true);
  }, [activeFilter, fetchItems, hasMore, items.length, loading, loadingMore]);

  const openInspector = useCallback((item: PublicShowcaseItem) => {
    setInspectorItem(item);
  }, []);

  const closeInspector = useCallback(() => {
    setInspectorItem(null);
  }, []);

  return {
    items,
    total,
    hasMore,
    loading,
    loadingMore,
    activeFilter,
    inspectorItem,
    setActiveFilter: handleFilterChange,
    openInspector,
    closeInspector,
    loadMore: handleLoadMore,
  };
}
