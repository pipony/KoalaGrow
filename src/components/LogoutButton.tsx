"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  return (
    <button
      className="text-sm text-gray-500 hover:text-gray-900"
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        await fetch("/api/auth/logout", { method: "DELETE" });
        router.push("/login");
        router.refresh();
      }}
    >
      {loading ? "退出中…" : "退出"}
    </button>
  );
}
