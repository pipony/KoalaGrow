"use client";

import { useEffect } from "react";
import { api } from "@/lib/client";
import type { ActiveTimer } from "@/lib/services/timers";

const BASE_TITLE = "KoalaGrow";

/** 计时中把标签页标题改为 "⏱ Nmin · KoalaGrow"（分钟数由 startedAt 算出，无漂移）。
    挂在 (app) layout：任意页面计时中都生效；60s 轮询感知开始/停止 */
export default function TimerTabTitle() {
  useEffect(() => {
    let timer: ActiveTimer = null;
    let alive = true;

    async function poll() {
      try {
        const d = (await api("/api/timer")) as { timer: ActiveTimer };
        timer = d.timer ?? null;
      } catch {
        // 会话过期/网络异常：保持现状，下轮再试
      }
    }

    function render() {
      if (!alive) return; // 卸载后在途的 poll 回调不再改标题
      if (timer) {
        const min = Math.max(1, Math.round((Date.now() - new Date(timer.startedAt).getTime()) / 60_000));
        document.title = `⏱ ${min}min · ${BASE_TITLE}`;
      } else {
        document.title = BASE_TITLE;
      }
    }

    poll().then(render);
    const pollId = setInterval(() => { poll().then(render); }, 60_000);
    const renderId = setInterval(render, 30_000); // 分钟数每分钟变一次，30s 刷新足够顺滑
    return () => {
      alive = false;
      clearInterval(pollId);
      clearInterval(renderId);
      document.title = BASE_TITLE;
    };
  }, []);

  return null;
}
