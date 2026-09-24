"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const STALE_MS = 60 * 60 * 1000; // 页面数据超过 1 小时视为过期

/** 隔夜/久置标签页自动刷新：标签页重新可见、或前台每 5 分钟检查时，
    若距加载超过 1 小时或已跨自然日（"今日"数据过期），router.refresh() 拉新服务端数据 */
export default function AutoRefresh() {
  const router = useRouter();

  useEffect(() => {
    let loadedAt = Date.now();
    let loadedDay = new Date().toDateString();

    function maybeRefresh() {
      if (document.visibilityState !== "visible") return;
      const now = new Date();
      if (now.getTime() - loadedAt >= STALE_MS || now.toDateString() !== loadedDay) {
        loadedAt = now.getTime();
        loadedDay = now.toDateString();
        router.refresh();
      }
    }

    document.addEventListener("visibilitychange", maybeRefresh);
    const id = setInterval(maybeRefresh, 5 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", maybeRefresh);
      clearInterval(id);
    };
  }, [router]);

  return null;
}
