import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { getTaskDetail, updateTask, deleteTask } from "@/lib/services/tasks";
import { updateTaskSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    return NextResponse.json(getTaskDetail(getDb(), Number(id)));
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const input = updateTaskSchema.parse(await req.json());
    return NextResponse.json(updateTask(getDb(), Number(id), input));
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    deleteTask(getDb(), Number(id));
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
