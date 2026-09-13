import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { moveResource } from "@/lib/services/resources";
import { apiError } from "@/lib/errors";

const moveSchema = z.object({ direction: z.enum(["up", "down"]) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { direction } = moveSchema.parse(await req.json());
    return NextResponse.json({ items: moveResource(getDb(), Number(id), direction) });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
