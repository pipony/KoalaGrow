import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getActiveTimer, startTimer } from "@/lib/services/timers";
import { apiError } from "@/lib/errors";

export async function GET() {
  try {
    return NextResponse.json({ timer: getActiveTimer(getDb()) });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}

const startSchema = z.object({ taskId: z.number().int().positive("taskId 必须为正整数") });

export async function POST(req: NextRequest) {
  try {
    const { taskId } = startSchema.parse(await req.json());
    return NextResponse.json({ timer: startTimer(getDb(), taskId) }, { status: 201 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
