import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { stopTimer } from "@/lib/services/timers";
import { apiError } from "@/lib/errors";

const stopSchema = z.object({
  memo: z.string().max(2000, "memo 太长").nullable().optional(),
  durationMin: z.number().int().min(0, "时长不能为负").max(24 * 60).nullable().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const input = stopSchema.parse(await req.json());
    // stopTimer 返回 { event: LearningEvent }，这里不再二次包装（裁定 6 / Fix round 1）
    return NextResponse.json(stopTimer(getDb(), input));
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
