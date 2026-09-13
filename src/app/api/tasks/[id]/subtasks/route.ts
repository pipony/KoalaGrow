import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { createSubtask } from "@/lib/services/subtasks";
import { subtaskCreateSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const input = subtaskCreateSchema.parse(await req.json());
    return NextResponse.json(createSubtask(getDb(), Number(id), input), { status: 201 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
