import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { listTasks, createTask } from "@/lib/services/tasks";
import { createTaskSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    return NextResponse.json(
      listTasks(getDb(), {
        status: sp.get("status") ?? undefined,
        category: sp.get("category") ?? undefined,
        tag: sp.get("tag") ?? undefined,
      }),
    );
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const input = createTaskSchema.parse(await req.json());
    return NextResponse.json(createTask(getDb(), input), { status: 201 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
