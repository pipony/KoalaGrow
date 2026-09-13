import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { createSubtask, createSubtasks } from "@/lib/services/subtasks";
import { subtaskCreateSchema } from "@/lib/validation";
import { apiError } from "@/lib/errors";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const parsed = subtaskCreateSchema.parse(await req.json());
    if ("titles" in parsed) {
      // 批量：按行导入，返回 { items: [...] }；全部为空白行时返回空列表（前端不刷新）
      return NextResponse.json({ items: createSubtasks(getDb(), Number(id), parsed.titles) }, { status: 201 });
    }
    return NextResponse.json(createSubtask(getDb(), Number(id), parsed), { status: 201 });
  } catch (e) {
    const { body, status } = apiError(e);
    return NextResponse.json(body, { status });
  }
}
