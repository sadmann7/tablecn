"use server";

import { eq, inArray } from "drizzle-orm";
import { updateTag } from "next/cache";

import { db } from "@/db/index";
import { type Task, tasks } from "@/db/schema";
import { takeFirstOrThrow } from "@/db/utils";
import { getErrorMessage } from "@/lib/error";

import type { UpdateTaskSchema } from "./validations";

import { generateRandomTasks } from "./utils";

export async function updateTask(input: UpdateTaskSchema & { id: string }) {
  try {
    await db
      .update(tasks)
      .set({
        title: input.title,
        label: input.label,
        status: input.status,
        priority: input.priority,
        estimatedHours: input.estimatedHours,
      })
      .where(eq(tasks.id, input.id))
      .returning({ id: tasks.id })
      .then(takeFirstOrThrow);

    updateTag("tasks");

    return { error: null };
  } catch (error) {
    return { error: getErrorMessage(error) };
  }
}

export async function updateTasks(input: {
  ids: string[];
  status?: Task["status"];
  priority?: Task["priority"];
}) {
  try {
    await db
      .update(tasks)
      .set({
        status: input.status,
        priority: input.priority,
      })
      .where(inArray(tasks.id, input.ids))
      .returning({ id: tasks.id })
      .then(takeFirstOrThrow);

    updateTag("tasks");

    return { error: null };
  } catch (error) {
    return { error: getErrorMessage(error) };
  }
}

export async function deleteTasks(input: { ids: string[] }) {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(tasks).where(inArray(tasks.id, input.ids));

      const takenCodes = await tx.select({ code: tasks.code }).from(tasks);

      // Fresh tasks take their place, so the demo keeps the same number of tasks.
      await tx.insert(tasks).values(
        generateRandomTasks(
          input.ids.length,
          takenCodes.map(({ code }) => code),
        ),
      );
    });

    updateTag("tasks");

    return { error: null };
  } catch (error) {
    return { error: getErrorMessage(error) };
  }
}
