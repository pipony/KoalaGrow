"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  return (
    <button
      className="text-sm text-gray-500 hover:text-gray-800"
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        try {
          // 服务端 DELETE 尽力而为清 cookie；失败也照样退出登录导航
          await fetch("/api/auth/logout", { method: "DELETE" });
        } finally {
          router.push("/login");
          router.refresh();
          setLoading(false);
        }
      }}
    >
      {loading ? "退出中…" : "退出"}
    </button>
  );
}
