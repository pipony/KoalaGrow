import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cancelTimer } from "@/lib/services/timers";
import { apiError } from "@/lib/errors";

export async function POST() {
  try {
    cancelTimer(getDb());
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
