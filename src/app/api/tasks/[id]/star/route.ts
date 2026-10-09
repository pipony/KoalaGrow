import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { setTaskStarred } from "@/lib/services/tasks";
import { starSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const input = starSchema.parse(await req.json());
    return NextResponse.json(setTaskStarred(getDb(), Number(id), input.starred));
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
